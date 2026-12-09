import {act, renderHook} from '@testing-library/react-native';

import {CurrentUserPersonalDetailsProvider} from '@components/CurrentUserPersonalDetailsProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import type useFilesValidation from '@hooks/useFilesValidation';

import Navigation from '@libs/Navigation/Navigation';

import useReceiptDrop from '@pages/inbox/report/ReportActionCompose/useReceiptDrop';

import {initMoneyRequest, setMoneyRequestParticipantsFromReport, setMultipleMoneyRequestParticipantsFromReport} from '@userActions/IOU/MoneyRequest';
import {setMoneyRequestReceipt} from '@userActions/IOU/Receipt';
import {buildOptimisticTransactionAndCreateDraft} from '@userActions/TransactionEdit';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';
import type * as OnyxTypes from '@src/types/onyx';

import React from 'react';
import Onyx from 'react-native-onyx';

import createMock from '../../utils/createMock';
import waitForBatchedUpdatesWithAct from '../../utils/waitForBatchedUpdatesWithAct';

jest.mock('@hooks/useFilesValidation', () => ({
    __esModule: true,
    default: (onFilesValidated: Parameters<typeof useFilesValidation>[0]) => {
        mockOnFilesValidated = onFilesValidated;
        return {validateFiles: jest.fn(), PDFValidationComponent: undefined};
    },
}));
jest.mock('@expensify/react-native-hybrid-app', () => ({
    __esModule: true,
    default: {isHybridApp: jest.fn(() => false)},
}));
jest.mock('@libs/Navigation/Navigation');
jest.mock('@userActions/IOU/MoneyRequest', () => ({
    initMoneyRequest: jest.fn(),
    setMoneyRequestParticipantsFromReport: jest.fn(),
    setMultipleMoneyRequestParticipantsFromReport: jest.fn(),
}));
jest.mock('@userActions/IOU/Receipt', () => ({
    replaceReceipt: jest.fn(),
    setMoneyRequestReceipt: jest.fn(),
}));
jest.mock('@userActions/TransactionEdit', () => ({
    buildOptimisticTransactionAndCreateDraft: jest.fn(),
}));

let mockOnFilesValidated: Parameters<typeof useFilesValidation>[0] = jest.fn();

function UserDataProviders({children}: {children: React.ReactNode}) {
    return React.createElement(OnyxListItemProvider, null, React.createElement(CurrentUserPersonalDetailsProvider, null, children));
}

function createDeferred<T = void>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return {promise, resolve};
}

describe('useReceiptDrop', () => {
    const accountID = 12345;
    const reportID = 'expense-report-1';
    const expenseReport = createMock<OnyxTypes.Report>({
        reportID,
        type: CONST.REPORT.TYPE.EXPENSE,
        chatReportID: 'chat-report-1',
    });

    beforeEach(async () => {
        await Onyx.clear();
        jest.clearAllMocks();
        await act(() => Onyx.set(ONYXKEYS.SESSION, {accountID}));
        jest.spyOn(URL, 'createObjectURL').mockReturnValue('blob:receipt');
    });

    it('waits for participants save to resolve before navigating to confirmation', async () => {
        // Given a receipt drop on an open expense report whose participants save has not finished yet
        const deferred = createDeferred();
        jest.mocked(initMoneyRequest).mockReturnValue(
            createMock<NonNullable<ReturnType<typeof initMoneyRequest>>>({
                transactionID: CONST.IOU.OPTIMISTIC_TRANSACTION_ID,
            }),
        );
        jest.mocked(setMoneyRequestParticipantsFromReport).mockReturnValue(deferred.promise as ReturnType<typeof setMoneyRequestParticipantsFromReport>);
        jest.mocked(setMultipleMoneyRequestParticipantsFromReport).mockReturnValue(deferred.promise as ReturnType<typeof setMultipleMoneyRequestParticipantsFromReport>);

        renderHook(
            () =>
                useReceiptDrop({
                    reportID,
                    report: expenseReport,
                    shouldAddOrReplaceReceipt: false,
                    transactionID: undefined,
                }),
            {wrapper: UserDataProviders},
        );
        await waitForBatchedUpdatesWithAct();

        // When the file is dropped
        const file = new File(['receipt'], 'receipt.png', {type: 'image/png'});
        await act(async () => {
            mockOnFilesValidated([file], []);
        });

        // Then the confirmation page is not opened yet, otherwise it would assign the default participants and replace the expense report with the workspace chat
        expect(jest.mocked(Navigation.navigate)).not.toHaveBeenCalled();

        // When the participants save finishes
        await act(async () => {
            deferred.resolve();
            await deferred.promise;
        });

        // Then the confirmation page opens for the report that received the drop
        expect(jest.mocked(Navigation.navigate)).toHaveBeenCalledTimes(1);
        expect(jest.mocked(Navigation.navigate)).toHaveBeenCalledWith(
            ROUTES.MONEY_REQUEST_STEP_CONFIRMATION.getRoute(CONST.IOU.ACTION.CREATE, CONST.IOU.TYPE.SUBMIT, CONST.IOU.OPTIMISTIC_TRANSACTION_ID, reportID),
        );
    });

    it('sets participants for all dropped transaction IDs when multiple files are dropped', async () => {
        // Given a drop of two receipts on an open expense report
        const deferred = createDeferred();
        jest.mocked(initMoneyRequest).mockReturnValue(
            createMock<NonNullable<ReturnType<typeof initMoneyRequest>>>({
                transactionID: CONST.IOU.OPTIMISTIC_TRANSACTION_ID,
            }),
        );
        jest.mocked(buildOptimisticTransactionAndCreateDraft).mockReturnValue(createMock<ReturnType<typeof buildOptimisticTransactionAndCreateDraft>>({transactionID: 'second-tx-id'}));
        jest.mocked(setMoneyRequestParticipantsFromReport).mockReturnValue(deferred.promise as ReturnType<typeof setMoneyRequestParticipantsFromReport>);
        jest.mocked(setMultipleMoneyRequestParticipantsFromReport).mockReturnValue(deferred.promise as ReturnType<typeof setMultipleMoneyRequestParticipantsFromReport>);

        renderHook(
            () =>
                useReceiptDrop({
                    reportID,
                    report: expenseReport,
                    shouldAddOrReplaceReceipt: false,
                    transactionID: undefined,
                }),
            {wrapper: UserDataProviders},
        );
        await waitForBatchedUpdatesWithAct();

        // When both files are dropped
        const firstFile = new File(['first'], 'first.png', {type: 'image/png'});
        const secondFile = new File(['second'], 'second.png', {
            type: 'image/png',
        });
        await act(async () => {
            mockOnFilesValidated([firstFile, secondFile], []);
        });

        // Then every dropped expense gets its participants saved in one call before navigating
        expect(jest.mocked(setMoneyRequestReceipt).mock.calls.map(([id]) => id)).toEqual([CONST.IOU.OPTIMISTIC_TRANSACTION_ID, 'second-tx-id']);
        expect(jest.mocked(setMultipleMoneyRequestParticipantsFromReport)).toHaveBeenCalledTimes(1);
        expect(jest.mocked(setMultipleMoneyRequestParticipantsFromReport)).toHaveBeenCalledWith([CONST.IOU.OPTIMISTIC_TRANSACTION_ID, 'second-tx-id'], expenseReport, accountID);
        expect(jest.mocked(Navigation.navigate)).not.toHaveBeenCalled();

        // When the save finishes
        await act(async () => {
            deferred.resolve();
            await deferred.promise;
        });

        // Then the confirmation page opens once
        expect(jest.mocked(Navigation.navigate)).toHaveBeenCalledTimes(1);
        expect(jest.mocked(Navigation.navigate)).toHaveBeenCalledWith(
            ROUTES.MONEY_REQUEST_STEP_CONFIRMATION.getRoute(CONST.IOU.ACTION.CREATE, CONST.IOU.TYPE.SUBMIT, CONST.IOU.OPTIMISTIC_TRANSACTION_ID, reportID),
        );
    });
});

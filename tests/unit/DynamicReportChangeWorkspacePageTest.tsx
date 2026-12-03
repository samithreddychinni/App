import {render} from '@testing-library/react-native';

import OnyxListItemProvider from '@components/OnyxListItemProvider';

import {openDraftWorkspaceRequest} from '@libs/actions/Policy/Policy';
import type * as PolicyActions from '@libs/actions/Policy/Policy';

import DynamicReportChangeWorkspacePage from '@pages/DynamicReportChangeWorkspacePage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Policy, Report, Transaction} from '@src/types/onyx';

import React from 'react';
import Onyx from 'react-native-onyx';

import {act} from '@testing-library/react-native';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

const REPORT_ID = 'report1';
const OWNER_ACCOUNT_ID = 1;
const OWNER_EMAIL = 'member@example.com';
let mockSelectRow: ((option: {policyID: string}) => void) | undefined;
let mockReportTransactions: Transaction[] = [];

jest.mock('@components/SelectionList', () => {
    function MockSelectionList({onSelectRow}: {onSelectRow: (option: {policyID: string}) => void}) {
        mockSelectRow = onSelectRow;
        return null;
    }
    return MockSelectionList;
});
jest.mock('@pages/inbox/report/withReportOrNotFound', () => {
    const report: Report = {reportID: 'report1', policyID: 'policyA', type: 'expense', ownerAccountID: 1, stateNum: 0, statusNum: 0};
    return () =>
        (WrappedComponent: React.ComponentType<{report: Report}>) =>
            function MockWithReport(props: Record<string, unknown>) {
                return (
                    <WrappedComponent
                        // eslint-disable-next-line react/jsx-props-no-spreading
                        {...props}
                        report={report}
                    />
                );
            };
});
jest.mock('@hooks/useReportTransactions', () => () => mockReportTransactions);
jest.mock('@hooks/useDynamicBackPath', () => () => '');
// The page renders outside a navigator, so keep the first selection without the screen's focus events.
jest.mock('@hooks/useInitialSelection', () => <T,>(selection: T) => selection);
jest.mock('@hooks/useInFlightRequests', () => ({useIsAppLoadPending: () => false}));
jest.mock('@components/Search/SearchContext', () => ({
    useSearchQueryContext: () => ({currentSearchQueryJSON: undefined, currentSearchKey: undefined}),
    useSearchResultsContext: () => ({currentSearchResults: undefined}),
}));
jest.mock('@libs/actions/Policy/Policy', () => ({
    ...jest.requireActual<typeof PolicyActions>('@libs/actions/Policy/Policy'),
    openDraftWorkspaceRequest: jest.fn(),
}));
jest.mock('@libs/Navigation/Navigation', () => ({
    goBack: jest.fn(),
    navigate: jest.fn(),
    getActiveRoute: jest.fn(() => ''),
    getActiveRouteWithoutParams: jest.fn(() => ''),
    isNavigationReady: jest.fn(() => Promise.resolve()),
    setNavigationActionToMicrotaskQueue: jest.fn((callback: () => void) => callback()),
}));

const distanceUnit = {
    customUnitID: 'unitB',
    name: CONST.CUSTOM_UNITS.NAME_DISTANCE,
    attributes: {unit: CONST.CUSTOM_UNITS.DISTANCE_UNIT_MILES},
    rates: {rateB: {customUnitRateID: 'rateB', name: 'Default Rate', rate: 80, enabled: true, currency: CONST.CURRENCY.USD}},
};

function makePolicy(policyID: string, withDistanceRates: boolean): Policy {
    return {
        id: policyID,
        name: policyID,
        type: CONST.POLICY.TYPE.TEAM,
        role: CONST.POLICY.ROLE.USER,
        owner: 'owner@example.com',
        outputCurrency: CONST.CURRENCY.USD,
        isPolicyExpenseChatEnabled: true,
        employeeList: {[OWNER_EMAIL]: {email: OWNER_EMAIL, role: CONST.POLICY.ROLE.USER}},
        ...(withDistanceRates ? {customUnits: {unitB: distanceUnit}} : {}),
    } as Policy;
}

const distanceTransaction = {
    transactionID: 'tx1',
    reportID: REPORT_ID,
    amount: -500,
    currency: CONST.CURRENCY.USD,
    created: '2026-12-03',
    merchant: '10 mi',
    iouRequestType: CONST.IOU.REQUEST_TYPE.DISTANCE_MANUAL,
    comment: {type: CONST.TRANSACTION.TYPE.CUSTOM_UNIT, customUnit: {name: CONST.CUSTOM_UNITS.NAME_DISTANCE, customUnitRateID: 'rateA', quantity: 10, distanceUnit: 'mi'}},
} as Transaction;

const cashTransaction = {transactionID: 'tx2', reportID: REPORT_ID, amount: -500, currency: CONST.CURRENCY.USD, created: '2026-12-03', merchant: 'Cafe'} as Transaction;

async function selectWorkspace(policyID: string) {
    render(
        <OnyxListItemProvider>
            <DynamicReportChangeWorkspacePage {...({} as React.ComponentProps<typeof DynamicReportChangeWorkspacePage>)} />
        </OnyxListItemProvider>,
    );
    await waitForBatchedUpdatesWithAct();
    act(() => mockSelectRow?.({policyID}));
    await waitForBatchedUpdatesWithAct();
}

describe('DynamicReportChangeWorkspacePage', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        await Onyx.multiSet({
            [ONYXKEYS.SESSION]: {accountID: OWNER_ACCOUNT_ID, email: OWNER_EMAIL},
            [ONYXKEYS.PERSONAL_DETAILS_LIST]: {[OWNER_ACCOUNT_ID]: {accountID: OWNER_ACCOUNT_ID, login: OWNER_EMAIL}},
            [`${ONYXKEYS.COLLECTION.POLICY}policyA`]: makePolicy('policyA', true),
            [`${ONYXKEYS.COLLECTION.POLICY}policyB`]: makePolicy('policyB', false),
            [`${ONYXKEYS.COLLECTION.POLICY}policyC`]: makePolicy('policyC', true),
        } as never);
        await waitForBatchedUpdatesWithAct();
    });

    it('loads the destination workspace when a member picks one whose distance rates they do not have yet', async () => {
        // Given a report with a distance expense, and a member whose copy of the destination workspace has no distance rates,
        // because members only receive them once they open something in that workspace
        mockReportTransactions = [distanceTransaction];

        // When the member picks that workspace
        await selectWorkspace('policyB');

        // Then its data is requested, so the move can reprice the expense and its new rate can be shown instead of "Rate not valid"
        expect(openDraftWorkspaceRequest).toHaveBeenCalledWith('policyB');
    });

    it('does not reload a destination workspace whose distance rates are already loaded', async () => {
        // Given a report with a distance expense, and a destination workspace whose rates the member already has
        mockReportTransactions = [distanceTransaction];

        // When the member picks that workspace
        await selectWorkspace('policyC');

        // Then no extra request is made
        expect(openDraftWorkspaceRequest).not.toHaveBeenCalled();
    });

    it('does not load the destination workspace for a report without distance expenses', async () => {
        // Given a report without distance expenses, which does not need distance rates to move
        mockReportTransactions = [cashTransaction];

        // When the member picks a workspace without loaded distance rates
        await selectWorkspace('policyB');

        // Then no extra request is made
        expect(openDraftWorkspaceRequest).not.toHaveBeenCalled();
    });
});

import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';

import type {ButtonProps} from '@components/Button';

import useAllTransactions from '@hooks/useAllTransactions';
import type useOnyx from '@hooks/useOnyx';

import {replaceReceipt} from '@libs/actions/IOU/Receipt';
import cropOrRotateImage from '@libs/cropOrRotateImage';
import getImageManipulator from '@libs/fileDownload/getImageManipulator';
import ReceiptStorage from '@libs/ReceiptStorage';
import type * as ReportActionsUtils from '@libs/ReportActionsUtils';

import type AttachmentModalContainerProps from '@pages/media/AttachmentModalScreen/AttachmentModalContainer/types';
import TransactionReceiptModalContent from '@pages/media/AttachmentModalScreen/routes/TransactionReceiptModalContent';
import type {AttachmentModalScreenProps} from '@pages/media/AttachmentModalScreen/types';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';
import type {Report, Transaction} from '@src/types/onyx';

import type ReactNative from 'react-native';

import React from 'react';
import ImageSize from 'react-native-image-size';
import Onyx from 'react-native-onyx';

import createMock from '../utils/createMock';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@libs/cropOrRotateImage', () => ({__esModule: true, default: jest.fn()}));
jest.mock('@libs/fileDownload/getImageManipulator', () => jest.fn());
jest.mock('react-native-image-size');
jest.mock('@libs/actions/IOU/Receipt', () => ({
    detachReceipt: jest.fn(),
    navigateToStartStepIfScanFileCannotBeRead: jest.fn(),
    replaceReceipt: jest.fn(),
    setMoneyRequestReceipt: jest.fn(),
}));
jest.mock('@libs/actions/OdometerTransactionUtils', () => ({removeMoneyRequestOdometerImage: jest.fn(), setMoneyRequestOdometerImage: jest.fn()}));
jest.mock('@libs/actions/Report', () => ({openReport: jest.fn()}));
jest.mock('@libs/ReceiptStorage', () => ({__esModule: true, default: {adopt: jest.fn(), toLocalUri: jest.fn(), resolve: jest.fn()}}));
jest.mock('@libs/Navigation/Navigation', () => ({__esModule: true, default: {goBack: jest.fn(), navigate: jest.fn(), dismissModal: jest.fn()}}));
jest.mock('@libs/ReportActionsUtils', () => ({
    getIOUActionForTransactionID: jest.requireActual<typeof ReportActionsUtils>('@libs/ReportActionsUtils').getIOUActionForTransactionID,
    getReportAction: jest.fn(),
    isTrackExpenseAction: () => false,
    resolveTransactionThreadReport: jest.requireActual<typeof ReportActionsUtils>('@libs/ReportActionsUtils').resolveTransactionThreadReport,
}));
// Permissions are fixed here so the test reaches the modal's rotate handler.
jest.mock('@libs/ReportUtils', () => ({canEditFieldOfMoneyRequest: () => true, isMoneyRequestReport: () => true, isTrackExpenseReport: () => false}));
jest.mock('@hooks/useAllTransactions', () => ({__esModule: true, default: jest.fn()}));
jest.mock('@hooks/useOnyx', () => ({__esModule: true, default: jest.requireActual<{useOnyx: typeof useOnyx}>('react-native-onyx').useOnyx}));
jest.mock('@hooks/usePolicy', () => ({__esModule: true, default: () => undefined}));
jest.mock('@hooks/useRestartOnOdometerImagesFailure', () => ({__esModule: true, default: jest.fn()}));
jest.mock('@hooks/useConfirmModal', () => ({__esModule: true, default: () => ({showConfirmModal: jest.fn()})}));
jest.mock('@hooks/useNetwork', () => ({__esModule: true, default: () => ({isOffline: false})}));
jest.mock('@hooks/useLocalize', () => ({__esModule: true, default: () => ({translate: (key: string) => key})}));
jest.mock('@hooks/useLazyAsset', () => ({useMemoizedLazyExpensifyIcons: () => ({})}));
jest.mock('@hooks/useThemeStyles', () => ({__esModule: true, default: () => ({})}));
jest.mock('@pages/media/AttachmentModalScreen/routes/hooks/useDownloadAttachment', () => ({__esModule: true, default: () => jest.fn()}));

jest.mock('@components/Button', () => {
    const {Pressable, Text} = jest.requireActual<typeof ReactNative>('react-native');
    function ReceiptButton({onPress, children, isDisabled}: ButtonProps) {
        return (
            <Pressable
                accessibilityRole="button"
                disabled={isDisabled}
                onPress={(event) => {
                    onPress?.(event);
                }}
            >
                {children}
            </Pressable>
        );
    }
    return {__esModule: true, default: Object.assign(ReceiptButton, {Icon: () => null, Text})};
});

// The crop view reports a crop as soon as it mounts, so the test can save a crop without dragging handles.
jest.mock('@components/ReceiptCropView', () => {
    const {useEffect} = jest.requireActual<typeof React>('react');
    function ReceiptCropView({onCropChange}: {onCropChange: (crop: {x: number; y: number; width: number; height: number}) => void}) {
        useEffect(() => {
            onCropChange({x: 0, y: 0, width: 300, height: 200});
        }, [onCropChange]);
        return null;
    }
    return {__esModule: true, default: ReceiptCropView};
});

// The container renders only the footer buttons and the crop view, so the test needs no carousel or navigation UI.
jest.mock('@pages/media/AttachmentModalScreen/AttachmentModalContainer', () => {
    const {View} = jest.requireActual<typeof ReactNative>('react-native');
    function ReceiptContainer({contentProps}: AttachmentModalContainerProps<typeof SCREENS.TRANSACTION_RECEIPT>) {
        return (
            <View>
                {contentProps.customAttachmentContent}
                {contentProps.footerActionButtons}
            </View>
        );
    }
    return {__esModule: true, default: ReceiptContainer};
});

type ReceiptScreenProps = AttachmentModalScreenProps<typeof SCREENS.TRANSACTION_RECEIPT>;
const transactionID = '123';
const reportID = '456';
const receiptName = 'receipt.jpeg';
const originalUri = 'file:///receipts/original.jpeg';
const manipulatedUri = 'file:///cache/manipulated.jpeg';
const durableUri = 'file:///receipts/durable.jpeg';
const resizedUri = 'file:///cache/resized.jpeg';

const receiptTransaction = createMock<Transaction>({
    transactionID,
    reportID,
    receipt: {source: originalUri, filename: receiptName, type: CONST.IMAGE_FILE_FORMAT.JPEG, state: CONST.IOU.RECEIPT_STATE.SCAN_READY},
});

describe('TransactionReceiptModalContent', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        jest.mocked(useAllTransactions).mockReturnValue({[`${ONYXKEYS.COLLECTION.TRANSACTION}${transactionID}`]: receiptTransaction});
        jest.mocked(ReceiptStorage.adopt).mockResolvedValue('durable.jpeg');
        jest.mocked(ReceiptStorage.toLocalUri).mockReturnValue(durableUri);
        jest.mocked(ReceiptStorage.resolve).mockImplementation((source) => (typeof source === 'string' ? source : undefined));
    });

    it('saves a rotated native receipt as the image manipulator result with the durable URI', async () => {
        // Given native image manipulation returns a plain result object instead of a web File
        jest.mocked(cropOrRotateImage).mockResolvedValue({uri: manipulatedUri, width: 640, height: 480, size: 12, name: receiptName, type: CONST.IMAGE_FILE_FORMAT.JPEG});
        await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${reportID}`, createMock<Report>({reportID, type: CONST.REPORT.TYPE.EXPENSE}));
        await Onyx.set(ONYXKEYS.SESSION, {accountID: 1});
        render(
            <TransactionReceiptModalContent
                navigation={createMock<ReceiptScreenProps['navigation']>({goBack: jest.fn()})}
                route={{key: 'receipt', name: SCREENS.TRANSACTION_RECEIPT, params: {reportID, transactionID}}}
            />,
        );
        await waitForBatchedUpdatesWithAct();

        // When the user rotates the receipt
        fireEvent.press(screen.getByText('common.rotate'));

        // Then the replacement keeps the native result's fields and points at the durable copy, because `new File` cannot read a native file URI
        await waitFor(() => expect(replaceReceipt).toHaveBeenCalledTimes(1));
        // And a receipt under the size limit is uploaded as it is, without a resize
        expect(getImageManipulator).not.toHaveBeenCalled();
        const replacementFile = jest.mocked(replaceReceipt).mock.calls.at(0)?.[0].file;
        expect(replacementFile).not.toBeInstanceOf(File);
        expect(replacementFile).toEqual({uri: durableUri, source: durableUri, width: 640, height: 480, size: 12, name: receiptName, type: CONST.IMAGE_FILE_FORMAT.JPEG});
    });

    async function renderReceiptModal() {
        await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${reportID}`, createMock<Report>({reportID, type: CONST.REPORT.TYPE.EXPENSE}));
        await Onyx.set(ONYXKEYS.SESSION, {accountID: 1});
        render(
            <TransactionReceiptModalContent
                navigation={createMock<ReceiptScreenProps['navigation']>({goBack: jest.fn()})}
                route={{key: 'receipt', name: SCREENS.TRANSACTION_RECEIPT, params: {reportID, transactionID}}}
            />,
        );
        await waitForBatchedUpdatesWithAct();
    }

    function mockOversizedEdit() {
        // Re-encoding the receipt at full quality makes it bigger than the upload limit the server accepts
        jest.mocked(cropOrRotateImage).mockResolvedValue({
            uri: manipulatedUri,
            width: 8000,
            height: 6000,
            size: CONST.API_ATTACHMENT_VALIDATIONS.MAX_SIZE + 1,
            name: receiptName,
            type: CONST.IMAGE_FILE_FORMAT.JPEG,
        });
        jest.mocked(ImageSize.getSize).mockResolvedValue({width: 8000, height: 6000});
        jest.mocked(getImageManipulator).mockResolvedValue(Object.assign(new File(['resized'], receiptName, {type: CONST.IMAGE_FILE_FORMAT.JPEG}), {uri: resizedUri}));
    }

    it('resizes a rotated receipt that is over the upload size limit before replacing it', async () => {
        // Given a rotation that produces a file over the upload size limit
        mockOversizedEdit();
        await renderReceiptModal();

        // When the user rotates the receipt
        fireEvent.press(screen.getByText('common.rotate'));

        // Then the rotated image is shrunk to the receipt dimensions, and the resized file is the one that is uploaded, so ReplaceReceipt is not rejected for its size
        await waitFor(() => expect(replaceReceipt).toHaveBeenCalledTimes(1));
        expect(getImageManipulator).toHaveBeenCalledWith(expect.objectContaining({fileUri: manipulatedUri, width: CONST.MAX_IMAGE_DIMENSION, height: 1800}));
        expect(ReceiptStorage.adopt).toHaveBeenCalledWith(resizedUri, receiptName);
        expect(jest.mocked(replaceReceipt).mock.calls.at(0)?.[0].file).toEqual(expect.objectContaining({uri: durableUri}));
    });

    it('resizes a cropped receipt that is over the upload size limit before replacing it', async () => {
        // Given a crop that produces a file over the upload size limit
        mockOversizedEdit();
        await renderReceiptModal();

        // When the user crops the receipt and saves it
        fireEvent.press(screen.getByText('receipt.crop'));
        await waitForBatchedUpdatesWithAct();
        fireEvent.press(screen.getByText('common.save'));

        // Then crop gets the same size check as rotate, and the resized file is the one that is uploaded
        await waitFor(() => expect(replaceReceipt).toHaveBeenCalledTimes(1));
        expect(getImageManipulator).toHaveBeenCalledWith(expect.objectContaining({fileUri: manipulatedUri}));
        expect(ReceiptStorage.adopt).toHaveBeenCalledWith(resizedUri, receiptName);
    });

    it.each([
        ['exactly at the upload size limit', CONST.API_ATTACHMENT_VALIDATIONS.MAX_SIZE],
        ['over the 10 MB pick-time receipt limit but under the upload size limit', CONST.API_ATTACHMENT_VALIDATIONS.RECEIPT_MAX_SIZE + 1],
    ])('uploads a rotated receipt %s without resizing it', async (_, size) => {
        // Given a rotation whose full-quality output still fits the limit the server accepts for ReplaceReceipt
        mockOversizedEdit();
        jest.mocked(cropOrRotateImage).mockResolvedValue({uri: manipulatedUri, width: 8000, height: 6000, size, name: receiptName, type: CONST.IMAGE_FILE_FORMAT.JPEG});
        await renderReceiptModal();

        // When the user rotates the receipt
        fireEvent.press(screen.getByText('common.rotate'));

        // Then the first encoding is uploaded as it is, so edits the server accepts today keep their full quality
        await waitFor(() => expect(replaceReceipt).toHaveBeenCalledTimes(1));
        expect(getImageManipulator).not.toHaveBeenCalled();
        expect(ReceiptStorage.adopt).toHaveBeenCalledWith(manipulatedUri, receiptName);
    });

    it('keeps the old receipt and lets the user rotate again when the resize fails', async () => {
        // Given a rotation over the upload size limit whose resize fails
        mockOversizedEdit();
        jest.mocked(getImageManipulator).mockRejectedValue(new Error('resize failed'));
        await renderReceiptModal();

        // When the user rotates the receipt
        fireEvent.press(screen.getByText('common.rotate'));
        await waitFor(() => expect(getImageManipulator).toHaveBeenCalledTimes(1));
        await waitForBatchedUpdatesWithAct();

        // Then nothing is saved or uploaded, so the old receipt stays
        expect(ReceiptStorage.adopt).not.toHaveBeenCalled();
        expect(replaceReceipt).not.toHaveBeenCalled();

        // And the Rotate button is enabled again, so the user can retry
        fireEvent.press(screen.getByText('common.rotate'));
        await waitFor(() => expect(cropOrRotateImage).toHaveBeenCalledTimes(2));
    });
});

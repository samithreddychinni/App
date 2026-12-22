import {act, fireEvent, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import type {PDFViewProps} from '@components/PDFView/types';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';
import ONYXKEYS from '@src/ONYXKEYS';

import type {ComponentType, Ref} from 'react';

import React from 'react';
import Onyx from 'react-native-onyx';

import {translateLocal} from '../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

type MockPDFProps = {
    onLoad: (pageCount: number) => void;
    onPageOnScreen?: (page: number) => void;
};

const mockSetPage = jest.fn<void, [number]>();
let mockPDF: MockPDFProps;

jest.mock('react-fast-pdf', () => {
    const {useImperativeHandle} = jest.requireActual<typeof React>('react');
    return {
        PDFPreviewer: ({ref, onLoadSuccess, onPageChange}: {ref?: Ref<unknown>; onLoadSuccess?: (pageCount: number) => void; onPageChange?: (page: number) => void}) => {
            useImperativeHandle(ref, () => ({setPage: mockSetPage}));
            mockPDF = {onLoad: (pageCount) => onLoadSuccess?.(pageCount), onPageOnScreen: onPageChange};
            return null;
        },
    };
});
jest.mock('react-native-pdf', () => {
    const {useImperativeHandle} = jest.requireActual<typeof React>('react');
    return ({ref, onLoadComplete, onPageChanged}: {ref?: Ref<unknown>; onLoadComplete: (pageCount: number, path: string) => void; onPageChanged?: (page: number) => void}) => {
        useImperativeHandle(ref, () => ({setPage: mockSetPage}));
        mockPDF = {onLoad: (pageCount) => onLoadComplete(pageCount, '/cache/receipt.pdf'), onPageOnScreen: onPageChanged};
        return null;
    };
});
jest.mock('react-pdf', () => ({pdfjs: {GlobalWorkerOptions: {}}, Document: () => null, Thumbnail: () => null}));
jest.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs', () => '', {virtual: true});
jest.mock('@components/PDFView/PDFPasswordForm', () => () => null);
jest.mock('@userActions/CanvasSize', () => ({retrieveMaxCanvasArea: jest.fn(), retrieveMaxCanvasHeight: jest.fn(), retrieveMaxCanvasWidth: jest.fn()}));

global.URL.createObjectURL = jest.fn(() => 'blob:pdf-worker');

// Jest resolves the native implementation by default, so each one is loaded by its explicit file name
const WebPDFView = jest.requireActual<{default: ComponentType<PDFViewProps>}>('@components/PDFView/index.web.tsx').default;
const NativePDFView = jest.requireActual<{default: ComponentType<PDFViewProps>}>('@components/PDFView/index.native.tsx').default;

const getPageLabel = (page: number, pageCount: number) => translateLocal('receipt.pageCount', {page, pageCount});

describe.each([
    ['web', WebPDFView],
    ['native', NativePDFView],
])('PDFView page navigator on %s', (_platform, PDFView) => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
        return IntlStore.load(CONST.LOCALES.EN);
    });

    beforeEach(() => {
        mockSetPage.mockClear();
    });

    const openPDF = async (pageCount: number, shouldShowPageNavigator = true) => {
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <PDFView
                    sourceURL="https://example.com/receipt.pdf"
                    onLoadComplete={jest.fn()}
                    shouldShowPageNavigator={shouldShowPageNavigator}
                />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
        act(() => mockPDF.onLoad(pageCount));
        await waitForBatchedUpdatesWithAct();
    };

    it('shows the page count and moves the PDF with the buttons', async () => {
        // Given a 3-page PDF receipt open in the viewer
        await openPDF(3);
        expect(screen.getByText(getPageLabel(1, 3))).toBeTruthy();

        // When the next button is pressed
        fireEvent.press(screen.getByLabelText(translateLocal('common.next')));

        // Then both the PDF and the label move to page 2
        expect(mockSetPage).toHaveBeenCalledWith(2);
        expect(screen.getByText(getPageLabel(2, 3))).toBeTruthy();
    });

    it('follows the page the user scrolls to', async () => {
        // Given a 3-page PDF receipt open in the viewer
        await openPDF(3);

        // When the user scrolls to the last page
        act(() => mockPDF.onPageOnScreen?.(3));

        // Then the label follows without moving the PDF again
        expect(screen.getByText(getPageLabel(3, 3))).toBeTruthy();
        expect(mockSetPage).not.toHaveBeenCalled();
    });

    it.each([
        ['a one-page PDF', 1, true],
        ['a PDF outside the receipt viewer', 3, false],
    ])('shows no navigator for %s', async (_case, pageCount, shouldShowPageNavigator) => {
        // Given a PDF that has nothing to page through or isn't a receipt
        // When it finishes loading
        await openPDF(pageCount, shouldShowPageNavigator);

        // Then no page label or button is shown
        expect(screen.queryByText(getPageLabel(1, pageCount))).toBeNull();
        expect(screen.queryByLabelText(translateLocal('common.next'))).toBeNull();
    });
});

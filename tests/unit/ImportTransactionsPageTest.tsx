import {act, fireEvent, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import Navigation from '@libs/Navigation/Navigation';

import ImportTransactionsPage from '@pages/settings/Wallet/ImportTransactionsPage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';

import React from 'react';
import Onyx from 'react-native-onyx';

import createRandomCard from '../utils/collections/card';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@react-navigation/native', () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const actualNav = jest.requireActual('@react-navigation/native');

    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return {
        ...actualNav,
        useNavigation: () => ({
            navigate: jest.fn(),
            goBack: jest.fn(),
            addListener: () => jest.fn(),
            isFocused: () => true,
        }),
        useIsFocused: () => true,
        useFocusEffect: jest.fn(),
        usePreventRemove: jest.fn(),
    };
});

jest.mock('@libs/Navigation/Navigation', () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    getActiveRoute: jest.fn(() => ''),
    getActiveRouteWithoutParams: jest.fn(() => ''),
    getTopmostReportId: jest.fn(() => undefined),
    isNavigationReady: jest.fn(() => Promise.resolve()),
    setNavigationActionToMicrotaskQueue: jest.fn(),
    removeScreenFromNavigationState: jest.fn(),
    dismissModal: jest.fn(),
}));

function renderImportTransactionsPage() {
    return render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
            <ImportTransactionsPage />
        </ComposeProviders>,
    );
}

describe('ImportTransactionsPage card display name prefill', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await act(async () => {
            await Onyx.clear();
            await waitForBatchedUpdatesWithAct();
        });
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('prefills Personal Card Upload 1 in Wallet and proceeds on Next', async () => {
        renderImportTransactionsPage();
        await waitForBatchedUpdatesWithAct();

        expect(screen.getByText('Personal Card Upload 1')).toBeOnTheScreen();
        expect(screen.queryByText('Required')).not.toBeOnTheScreen();

        fireEvent.press(screen.getByText('Next'));
        await waitForBatchedUpdatesWithAct();

        expect(Navigation.navigate).toHaveBeenCalledWith(ROUTES.SETTINGS_WALLET_IMPORT_TRANSACTIONS_SPREADSHEET.getRoute());
    });

    it('uses the next available personal card number and ignores company cards, renamed cards, and deleted cards', async () => {
        await act(async () => {
            await Onyx.set(ONYXKEYS.CARD_LIST, {
                '1': {
                    ...createRandomCard(1),
                    cardID: 1,
                    fundID: '0',
                    bank: CONST.PERSONAL_CARDS.BANK_NAME.CSV,
                    state: CONST.EXPENSIFY_CARD.STATE.OPEN,
                    nameValuePairs: {cardTitle: 'Personal Card Upload 1'},
                },
                '2': {
                    ...createRandomCard(2),
                    cardID: 2,
                    fundID: '0',
                    bank: CONST.PERSONAL_CARDS.BANK_NAME.CSV,
                    state: CONST.EXPENSIFY_CARD.STATE.OPEN,
                    nameValuePairs: {cardTitle: 'Personal Card Upload 2'},
                },
                '3': {
                    ...createRandomCard(3),
                    cardID: 3,
                    fundID: '888',
                    bank: 'vcf1',
                    state: CONST.EXPENSIFY_CARD.STATE.OPEN,
                    nameValuePairs: {cardTitle: 'Personal Card Upload 3'},
                },
            });
            await Onyx.set(ONYXKEYS.NVP_EXPENSIFY_COMPANY_CARDS_CUSTOM_NAMES, {
                '2': 'My Renamed Card',
            });
            await Onyx.set(ONYXKEYS.NVP_SAVED_CSV_COLUMN_LAYOUT_LIST, {
                '2': {name: 'Personal Card Upload 2'},
            });
            await waitForBatchedUpdatesWithAct();
        });

        renderImportTransactionsPage();
        await waitForBatchedUpdatesWithAct();

        expect(screen.getByText('Personal Card Upload 2')).toBeOnTheScreen();
    });

    it('preserves a custom card name and keeps required validation when cleared to an empty string', async () => {
        await act(async () => {
            await Onyx.set(ONYXKEYS.IMPORTED_SPREADSHEET, {
                importTransactionSettings: {cardDisplayName: 'Custom Personal Card'},
            });
            await waitForBatchedUpdatesWithAct();
        });

        const {rerender} = renderImportTransactionsPage();
        await waitForBatchedUpdatesWithAct();
        expect(screen.getByText('Custom Personal Card')).toBeOnTheScreen();

        await act(async () => {
            await Onyx.merge(ONYXKEYS.IMPORTED_SPREADSHEET, {
                importTransactionSettings: {cardDisplayName: ''},
            });
            await waitForBatchedUpdatesWithAct();
        });
        rerender(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <ImportTransactionsPage />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();

        expect(screen.queryByText('Personal Card Upload 1')).not.toBeOnTheScreen();
        expect(screen.getByText('Required')).toBeOnTheScreen();

        fireEvent.press(screen.getByText('Next'));
        expect(Navigation.navigate).not.toHaveBeenCalled();
        expect(screen.getByText('This field is required')).toBeOnTheScreen();
    });

    it('clears importTransactionSettings on unmount so reopening recomputes the default name', async () => {
        const {unmount} = renderImportTransactionsPage();
        await waitForBatchedUpdatesWithAct();

        expect(screen.getByText('Personal Card Upload 1')).toBeOnTheScreen();

        await act(async () => {
            await Onyx.set(ONYXKEYS.CARD_LIST, {
                '10': {
                    ...createRandomCard(10),
                    cardID: 10,
                    fundID: '0',
                    bank: CONST.PERSONAL_CARDS.BANK_NAME.CSV,
                    state: CONST.EXPENSIFY_CARD.STATE.OPEN,
                    nameValuePairs: {cardTitle: 'Personal Card Upload 1'},
                },
            });
            await waitForBatchedUpdatesWithAct();
        });

        unmount();
        await waitForBatchedUpdatesWithAct();

        renderImportTransactionsPage();
        await waitForBatchedUpdatesWithAct();

        expect(screen.getByText('Personal Card Upload 2')).toBeOnTheScreen();
    });
});

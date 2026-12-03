/**
 * Spend can hold some splits of an expense only in the search results, while saving a split draft deletes every split it does not list.
 * The original is never in those results: only opening its report brings it, into Onyx.
 */
import {renderHook} from '@testing-library/react-native';

import {CurrencyListContextProvider} from '@components/CurrencyListContextProvider';

import type {CurrencyListActionsContextType} from '@hooks/useCurrencyList';
import {useCurrencyListActions} from '@hooks/useCurrencyList';

import {updateSplitTransactions} from '@libs/actions/IOU/SplitTransactionUpdate';
import initSplitExpense from '@libs/actions/SplitExpenses';
import * as API from '@libs/API';
import {getChildTransactions} from '@libs/TransactionUtils';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Report, Transaction} from '@src/types/onyx';

import Onyx from 'react-native-onyx';

import createRandomTransaction from '../utils/collections/transaction';
import createMock from '../utils/createMock';
import getOnyxValue from '../utils/getOnyxValue';
import {translateLocal} from '../utils/TestHelper';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';
import currencyList from './currencyList.json';

jest.mock('@src/libs/Navigation/Navigation', () => ({
    navigate: jest.fn(),
    getActiveRoute: jest.fn(() => ''),
    getActiveRouteWithoutParams: jest.fn(() => ''),
    navigationRef: {getRootState: jest.fn(), isReady: jest.fn(() => true)},
}));

jest.mock('@react-navigation/native');

jest.mock('@libs/Navigation/helpers/isSearchTopmostFullScreenRoute', () => jest.fn(() => true));

jest.mock('@libs/Navigation/helpers/dynamicRoutesUtils/createDynamicRoute', () => jest.fn((route: string) => route));

const ORIGINAL_ID = 'original';
const REPORT = createMock<Report>({reportID: '1', type: CONST.REPORT.TYPE.EXPENSE});

function buildExpense(transactionID: string, amount: number, overrides: Partial<Transaction> = {}): Transaction {
    return {
        ...createRandomTransaction(1),
        transactionID,
        reportID: REPORT.reportID,
        amount,
        modifiedAmount: '',
        currency: CONST.CURRENCY.USD,
        comment: {originalTransactionID: ORIGINAL_ID, source: CONST.IOU.TYPE.SPLIT},
        ...overrides,
    };
}

const original = buildExpense(ORIGINAL_ID, -300, {reportID: CONST.REPORT.SPLIT_REPORT_ID, comment: {type: CONST.TRANSACTION.TYPE.CUSTOM_UNIT}});
const children = ['child1', 'child2', 'child3'].map((transactionID) => buildExpense(transactionID, -100));
const toCollection = (transactions: Transaction[]) => Object.fromEntries(transactions.map((transaction) => [`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction]));
const searchTransactions = toCollection(children);

let currencyListActions: CurrencyListActionsContextType;
let unmountCurrencyList: () => void;

beforeAll(async () => {
    Onyx.init({keys: ONYXKEYS});
    await IntlStore.load(CONST.LOCALES.EN);
});

beforeEach(async () => {
    await Onyx.clear();
    await Onyx.merge(ONYXKEYS.CURRENCY_LIST, currencyList);
    await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${REPORT.reportID}`, REPORT);
    await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}${ORIGINAL_ID}`, original);
    const {result, unmount} = renderHook(useCurrencyListActions, {wrapper: CurrencyListContextProvider});
    await waitForBatchedUpdates();
    currencyListActions = result.current;
    unmountCurrencyList = unmount;
});

afterEach(() => {
    unmountCurrencyList();
    jest.clearAllMocks();
});

async function openSplits(options: Parameters<typeof initSplitExpense>[8]) {
    initSplitExpense(children[0], REPORT, undefined, undefined, undefined, CONST.CURRENCY.USD, currencyListActions.getCurrencyDecimals, currencyListActions.getCurrencySymbol, options);
    await waitForBatchedUpdates();
}

const getDraft = (transactionID: string) => getOnyxValue(`${ONYXKEYS.COLLECTION.SPLIT_TRANSACTION_DRAFT}${transactionID}`);

describe('initSplitExpense with search results', () => {
    it('reads the original from the same set as the splits', async () => {
        // Given an original that, like the splits, only the search results hold
        await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${ORIGINAL_ID}`, null);

        // When one of the splits is opened for editing
        await openSplits({searchTransactions: {...searchTransactions, ...toCollection([original])}});

        // Then the draft takes its amount from that original, as the splits have to add up to it
        const draft = await getDraft(ORIGINAL_ID);
        expect(draft?.amount).toBe(300);
        expect(draft?.comment?.splitExpenses).toHaveLength(3);
    });

    it.each([
        ['only the selected split', [children[0]]],
        ['no split at all', []],
        ['two of the three splits', [children[0], children[1]]],
    ])('lists every split when, besides the original, Onyx holds %s', async (_label, onyxTransactions) => {
        // Given a cache where some splits are only in the search results
        for (const transaction of onyxTransactions) {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction);
        }

        // When one of the splits is opened for editing
        await openSplits({searchTransactions});

        // Then the draft lists all the splits the split page will compare it with on Save, so none gets deleted
        const draft = await getDraft(ORIGINAL_ID);
        const pageChildIDs = getChildTransactions({...searchTransactions, ...toCollection(onyxTransactions)}, ORIGINAL_ID).map((transaction) => transaction?.transactionID);
        expect(draft?.comment?.splitExpenses?.map((split) => split.transactionID).sort()).toEqual(pageChildIDs.sort());
        expect(pageChildIDs).toHaveLength(3);
        expect(draft?.amount).toBe(300);
        // And the selected split is never split again as if it were a new expense
        expect(await getDraft(children[0].transactionID)).toBeUndefined();
    });

    it('keeps the splits that only the search results hold when the draft is saved', async () => {
        // Given a cache where Onyx holds only the original and the selected split, so the other splits are only in the search results
        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}child1`, children[0]);
        await openSplits({searchTransactions});
        const draft = await getDraft(ORIGINAL_ID);
        const write = jest.spyOn(API, 'write').mockImplementation(() => Promise.resolve());

        // When the draft is saved with the transactions the split page reads
        updateSplitTransactions({
            ...createMock<Parameters<typeof updateSplitTransactions>[0]>({}),
            translate: translateLocal,
            getCurrencyDecimals: currencyListActions.getCurrencyDecimals,
            getCurrencySymbol: currencyListActions.getCurrencySymbol,
            allTransactionsList: {...searchTransactions, ...toCollection([original, children[0]])},
            allReportsList: {[`${ONYXKEYS.COLLECTION.REPORT}${REPORT.reportID}`]: REPORT},
            transactionData: {reportID: REPORT.reportID, originalTransactionID: ORIGINAL_ID, splitExpenses: draft?.comment?.splitExpenses ?? [], splitExpensesTotal: 300},
            expenseReport: REPORT,
            transactionReport: REPORT,
            currentUserPersonalDetails: {accountID: 1, login: 'test@example.com'},
            personalDetails: {},
            personalDetailsByLogins: {},
            policyRecentlyUsedCurrencies: [],
            formatPhoneNumber: (phoneNumber) => phoneNumber,
        });

        // Then the request keeps every split, as one missing from it would be deleted
        const sentIDs = Object.entries(write.mock.lastCall?.[1] ?? {})
            .filter(([key]) => key.endsWith('[transactionID]'))
            .map(([, value]) => String(value));
        expect(sentIDs.sort()).toEqual(children.map((child) => child.transactionID));
    });

    it('prefers the Onyx copy of a split over the search results', async () => {
        // Given a split edited after the search ran
        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}child2`, {...children[1], amount: -150});

        // When the splits are opened
        await openSplits({searchTransactions});

        // Then the newer amount is used
        const draft = await getDraft(ORIGINAL_ID);
        expect(draft?.comment?.splitExpenses?.find((split) => split.transactionID === 'child2')?.amount).toBe(150);
    });
});

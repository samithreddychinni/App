import {act, renderHook} from '@testing-library/react-native';

import useShowNotFoundPageInIOUStep from '@hooks/useShowNotFoundPageInIOUStep';

import {updateMultipleMoneyRequests} from '@libs/actions/IOU/BulkEdit';
import {changeTransactionsReport} from '@libs/actions/Transaction';
import * as API from '@libs/API';
import {getSecondaryTransactionThreadActions, isMergeActionForSelectedTransactions, isSplitAction} from '@libs/ReportSecondaryActionUtils';
import {canCurrentUserEditUnreportedExpense, canEditFieldOfMoneyRequest, canEditMoneyRequest, canEditMultipleTransactions} from '@libs/ReportUtils';

import initOnyxDerivedValues from '@userActions/OnyxDerived';
import {getTransactionEditPermissions} from '@userActions/TransactionInlineEdit';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {CardList, Report, ReportAction, ReportActions, SearchResults, Transaction} from '@src/types/onyx';

import type {OnyxCollection} from 'react-native-onyx';

import Onyx from 'react-native-onyx';

import createRandomReportAction from '../utils/collections/reportActions';
import {createExpenseReport, createRandomReport} from '../utils/collections/reports';
import createRandomTransaction from '../utils/collections/transaction';
import getOnyxValue from '../utils/getOnyxValue';
import {getCurrencyDecimalsLocal, getCurrencySymbolLocal, getGlobalFetchMock} from '../utils/TestHelper';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

jest.mock('@expensify/react-native-hybrid-app', () => ({isHybridApp: () => false}));

const ME = 5;
const MEMBER = 6;
const CARD = 777;
const SELF_DM = 'selfDM';
const REPORT = '483';
const OWN_CARD = {[CARD]: {cardID: CARD, bank: 'vcf'}} as unknown as CardList;
// What updateWorkspaceCompanyCard merges into the admin's card list for a member's card: no cardID
const PARTIAL_CARD = {[CARD]: {lastScrapeResult: 200}} as unknown as CardList;

const buildTransaction = (id: number): Transaction => ({
    ...createRandomTransaction(id),
    transactionID: String(id),
    reportID: CONST.REPORT.UNREPORTED_REPORT_ID,
    managedCard: true,
    cardID: CARD,
});

const buildIOUAction = (id: number, actorAccountID: number) => ({
    ...createRandomReportAction(id),
    actionName: CONST.REPORT.ACTIONS.TYPE.IOU,
    actorAccountID,
    originalMessage: {IOUTransactionID: String(id), type: CONST.IOU.REPORT_ACTION_TYPE.TRACK, amount: 100, currency: CONST.CURRENCY.USD},
});

const actionsKey = (reportID: string) => `${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${reportID}` as const;

const toActions = (...actions: ReportAction[]): ReportActions => Object.fromEntries(actions.map((action) => [action.reportActionID, action]));

const canBulkEdit = (reportActions: OnyxCollection<ReportActions>, cardList?: CardList, snapshot?: SearchResults['data']) =>
    canEditMultipleTransactions([buildTransaction(1), buildTransaction(2)], reportActions, {}, {}, undefined, false, snapshot, cardList);

function bulkSave(reportActions: OnyxCollection<ReportActions>, cardList?: CardList) {
    const writeSpy = jest.spyOn(API, 'write').mockImplementation(jest.fn());
    updateMultipleMoneyRequests({
        isVendorMatchingBetaEnabled: false,
        personalDetailsList: undefined,
        transactionIDs: ['1'],
        changes: {comment: 'new description'},
        policy: undefined,
        reports: {},
        transactions: {[`${ONYXKEYS.COLLECTION.TRANSACTION}1`]: buildTransaction(1)},
        reportActions,
        policyCategories: undefined,
        policyTags: {},
        violations: undefined,
        hash: undefined,
        currentUserAccountID: ME,
        delegateAccountID: undefined,
        getCurrencyDecimals: getCurrencyDecimalsLocal,
        getCurrencySymbol: getCurrencySymbolLocal,
        rules: undefined,
        cardList,
    });
    const calls = writeSpy.mock.calls.length;
    writeSpy.mockRestore();
    return calls;
}

const inlinePermissions = (parentReportAction: ReportAction | undefined, cardList?: CardList) =>
    getTransactionEditPermissions({
        transaction: buildTransaction(1),
        parentReportAction,
        parentReport: undefined,
        policy: undefined,
        transactionThreadReport: undefined,
        policyCategories: undefined,
        policyTags: undefined,
        transactionThreadNVP: undefined,
        chatReportNVP: undefined,
        reportNameValuePairs: undefined,
        originalTransaction: undefined,
        cardList,
        rules: undefined,
    });

async function isEditStepNotFound(action: ReportAction) {
    const thread: Report = {...createRandomReport(33, undefined), parentReportID: '34', parentReportActionID: action.reportActionID};
    await Onyx.merge(actionsKey('34'), toActions(action));
    const {result} = renderHook(() => useShowNotFoundPageInIOUStep(CONST.IOU.ACTION.EDIT, CONST.IOU.TYPE.TRACK, undefined, thread, buildTransaction(1)));
    await waitForBatchedUpdates();
    return result.current;
}

const canEditField = (reportAction: ReportAction, fieldToEdit: (typeof CONST.EDIT_REQUEST_FIELD)[keyof typeof CONST.EDIT_REQUEST_FIELD], cardList?: CardList) =>
    canEditFieldOfMoneyRequest({reportAction, fieldToEdit, transaction: buildTransaction(1), reportNameValuePairs: undefined, rules: undefined, cardList});

const canEditSingle = (reportAction: ReportAction, cardList?: CardList) =>
    canEditMoneyRequest(
        reportAction as ReportAction<typeof CONST.REPORT.ACTIONS.TYPE.IOU>,
        buildTransaction(1),
        undefined,
        false,
        undefined,
        undefined,
        undefined,
        false,
        undefined,
        false,
        cardList,
    );

describe('unreported managed card expense holder', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
        initOnyxDerivedValues();
    });

    beforeEach(async () => {
        global.fetch = getGlobalFetchMock();
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: ME, email: 'me@x.com'});
        await Onyx.merge(ONYXKEYS.SELF_DM_REPORT_ID, SELF_DM);
        await waitForBatchedUpdates();
    });

    describe('card holder', () => {
        it.each([CONST.DEFAULT_NUMBER_ID, undefined])('can edit in the single view and edit URL with their card, whatever actor (%s) the IOU action names', async (actorAccountID) => {
            // Given the holder's card list entry, and an IOU action that doesn't name them, like the legacy placeholder
            const action = {...buildIOUAction(1, CONST.DEFAULT_NUMBER_ID), actorAccountID};
            await Onyx.merge(ONYXKEYS.CARD_LIST, OWN_CARD);

            // When checking the single view, its restricted fields and the edit URL
            // Then they can edit, because the card is theirs
            expect(canEditSingle(action, OWN_CARD)).toBe(true);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.DESCRIPTION, OWN_CARD)).toBe(true);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.DATE, OWN_CARD)).toBe(true);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.MERCHANT, OWN_CARD)).toBe(true);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.AMOUNT, OWN_CARD)).toBe(false);
            expect(await isEditStepNotFound(action)).toBe(false);
        });

        it.each(['Onyx', 'the search snapshot'])('can bulk edit without a card list entry when their self DM actions are in %s', (source) => {
            // Given no card list entry, but the holder's own track actions in their self DM
            const selfDM = {[actionsKey(SELF_DM)]: toActions(buildIOUAction(1, ME), buildIOUAction(2, ME))};

            // When checking whether Edit multiple is offered
            const result = source === 'Onyx' ? canBulkEdit(selfDM) : canBulkEdit({}, undefined, selfDM as unknown as SearchResults['data']);

            // Then it is, because only the holder has these in their self DM
            expect(result).toBe(true);
        });

        it('has the bulk save sent without a card list entry', () => {
            // Given no card list entry, but the holder's own track action in their self DM
            // When saving a bulk edit
            // Then the update is sent
            expect(bulkSave({[actionsKey(SELF_DM)]: toActions(buildIOUAction(1, ME))})).toBe(1);
        });
    });

    describe('shared unreported expense check', () => {
        it('allows a cash expense without reading the self DM actions', () => {
            // Given an unreported cash expense
            const getSelfDMReportActions = jest.fn();

            // When checking whether the current user can edit it
            const result = canCurrentUserEditUnreportedExpense({...buildTransaction(1), managedCard: false}, undefined, getSelfDMReportActions);

            // Then it is allowed without the self DM lookup, which can scan every report
            expect(result).toBe(true);
            expect(getSelfDMReportActions).not.toHaveBeenCalled();
        });

        it.each([
            [ME, true],
            [MEMBER, false],
        ])('decides a card expense from the supplied self DM actions (actor %s)', (actorAccountID, expected) => {
            // Given a managed card expense without a card list entry
            // When checking it against a track action by that actor
            const result = canCurrentUserEditUnreportedExpense(buildTransaction(1), undefined, () => toActions(buildIOUAction(1, actorAccountID)));

            // Then only the current user's own action proves they hold the card
            expect(result).toBe(expected);
        });

        it('opens the edit step once the self DM actions load', async () => {
            // Given the holder, with no card list entry, on an edit step opened before their self DM actions loaded
            const action = buildIOUAction(1, ME);
            const thread: Report = {...createRandomReport(33, undefined), parentReportID: SELF_DM, parentReportActionID: action.reportActionID};
            const {result} = renderHook(() => useShowNotFoundPageInIOUStep(CONST.IOU.ACTION.EDIT, CONST.IOU.TYPE.TRACK, undefined, thread, buildTransaction(1)));
            await waitForBatchedUpdates();
            expect(result.current).toBe(true);

            // When the self DM actions arrive
            await act(async () => {
                await Onyx.merge(actionsKey(SELF_DM), toActions(action));
                await waitForBatchedUpdates();
            });

            // Then the view re-renders with access, so reading the holder proof outside the view's props isn't stale
            expect(result.current).toBe(false);
        });
    });

    describe('merge and split', () => {
        const selfDM = {reportID: SELF_DM, type: CONST.REPORT.TYPE.CHAT, chatType: CONST.REPORT.CHAT_TYPE.SELF_DM} as Report;
        const cardExpense: Transaction = {...buildTransaction(1), amount: 100, status: CONST.TRANSACTION.STATUS.POSTED, comment: {}, receipt: undefined, iouRequestType: undefined};
        const cashExpense: Transaction = {...cardExpense, transactionID: '2', managedCard: false, cardID: undefined, bank: '', cardName: CONST.EXPENSE.TYPE.CASH_CARD_NAME};

        const canSplit = (cardList: CardList) => isSplitAction(selfDM, [cardExpense], undefined, 'me@x.com', ME, undefined, undefined, undefined, undefined, cardList);
        const canBulkMerge = (transactions: Transaction[], cardList: CardList) => isMergeActionForSelectedTransactions(transactions, [], [], undefined, undefined, ME, cardList);
        const singleViewActions = (cardList: CardList) =>
            getSecondaryTransactionThreadActions({
                currentUserLogin: 'me@x.com',
                currentUserAccountID: ME,
                parentReport: selfDM,
                parentReportActions: undefined,
                reportTransaction: cardExpense,
                reportAction: undefined,
                originalTransaction: undefined,
                policy: undefined,
                isChatReportArchived: false,
                rules: undefined,
                cardList,
            });

        it.each([
            ['the card holder', OWN_CARD, true],
            ['an admin who is not the holder', PARTIAL_CARD, false],
        ])('offers merge and split on an unreported card expense only to its holder (%s)', (viewer, cardList, expected) => {
            // Given a posted unreported card expense
            // When checking the single view, the split check and both bulk selections
            const actions = singleViewActions(cardList);

            // Then only the holder gets Merge and Split, because both rewrite the expense
            expect(actions.includes(CONST.REPORT.TRANSACTION_SECONDARY_ACTIONS.SPLIT)).toBe(expected);
            expect(actions.includes(CONST.REPORT.TRANSACTION_SECONDARY_ACTIONS.MERGE)).toBe(expected);
            expect(canSplit(cardList)).toBe(expected);
            expect(canBulkMerge([cardExpense], cardList)).toBe(expected);
            expect(canBulkMerge([cashExpense, cardExpense], cardList)).toBe(expected);
        });
    });

    describe('admin who is not the holder', () => {
        it.each([SELF_DM, undefined])('cannot edit after moving the expense into a report and unreporting it (own self DM: %s)', async (selfDMReportID) => {
            // Given an admin, with only the partial card entry, moving a member's card expense whose IOU action isn't loaded
            await Onyx.set(ONYXKEYS.SELF_DM_REPORT_ID, selfDMReportID ?? null);
            const report = {...createExpenseReport(483), reportID: REPORT, ownerAccountID: MEMBER, stateNum: 0, statusNum: 0};
            await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${REPORT}`, report);
            await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}1`, buildTransaction(1));
            await waitForBatchedUpdates();
            const base = {
                transactionIDs: ['1'],
                allTransactionViolation: {},
                accountID: ME,
                email: 'me@x.com',
                isASAPSubmitBetaEnabled: false,
                isVendorMatchingBetaEnabled: false,
                isTrackIntentUser: false,
                delegateAccountID: undefined,
                personalPolicyOutputCurrency: CONST.CURRENCY.USD,
                selfDMReportActions: {},
                reports: {[`${ONYXKEYS.COLLECTION.REPORT}${REPORT}`]: report},
                getCurrencyDecimals: getCurrencyDecimalsLocal,
                getCurrencySymbol: getCurrencySymbolLocal,
                rules: undefined,
                personalDetailsByLogins: {},
                policyTagList: {},
                currentUserPersonalDetails: {accountID: ME, login: 'me@x.com', email: 'me@x.com'},
                cardList: PARTIAL_CARD,
                policy: undefined,
            };

            // When they move it into the member's report and then remove it from the report
            changeTransactionsReport({...base, transactions: [buildTransaction(1)], newReport: report});
            await waitForBatchedUpdates();
            changeTransactionsReport({...base, transactions: [{...buildTransaction(1), reportID: REPORT}], newReport: undefined});
            await waitForBatchedUpdates();

            const unreportedActions = await getOnyxValue(actionsKey(CONST.REPORT.UNREPORTED_REPORT_ID));
            const unreportedAction = Object.values(unreportedActions ?? {}).find((action) => action?.actionName === CONST.REPORT.ACTIONS.TYPE.IOU);
            // The optimistic action names the admin, which is why the actor alone can't decide
            expect(unreportedAction?.actorAccountID).toBe(ME);
            const allActions = {
                [actionsKey(CONST.REPORT.UNREPORTED_REPORT_ID)]: unreportedActions,
                [actionsKey(REPORT)]: await getOnyxValue(actionsKey(REPORT)),
                [actionsKey(SELF_DM)]: await getOnyxValue(actionsKey(SELF_DM)),
            };

            // Then no surface lets them edit, while moving it stays possible
            const action = unreportedAction as ReportAction;
            expect(canEditSingle(action, PARTIAL_CARD)).toBe(false);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.DESCRIPTION, PARTIAL_CARD)).toBe(false);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.DATE, PARTIAL_CARD)).toBe(false);
            expect(canEditField(action, CONST.EDIT_REQUEST_FIELD.REPORT, PARTIAL_CARD)).toBe(true);
            expect(inlinePermissions(action, PARTIAL_CARD).canEditDescription).toBe(false);
            expect(await isEditStepNotFound(action)).toBe(true);
            expect(canEditMultipleTransactions([buildTransaction(1), {...buildTransaction(1)}], allActions, {}, {}, undefined, false, undefined, PARTIAL_CARD)).toBe(false);
            expect(bulkSave(allActions, PARTIAL_CARD)).toBe(0);
        });

        it.each([REPORT, CONST.REPORT.UNREPORTED_REPORT_ID, 'memberSelfDM'])('cannot bulk edit from a stale search snapshot naming them as actor on report %s', (reportID) => {
            // Given a snapshot that kept the admin's optimistic actions outside their own self DM
            const snapshot = {[actionsKey(reportID)]: toActions(buildIOUAction(1, ME), buildIOUAction(2, ME))} as unknown as SearchResults['data'];

            // When checking whether Edit multiple is offered
            // Then it is not
            expect(canBulkEdit({}, PARTIAL_CARD, snapshot)).toBe(false);
        });

        it("cannot edit from the member's action", async () => {
            // Given the member's own track action as the server returns it
            const action = buildIOUAction(1, MEMBER);

            // When checking each surface
            // Then none lets the admin edit
            expect(canEditSingle(action, PARTIAL_CARD)).toBe(false);
            expect(inlinePermissions(action, PARTIAL_CARD).canEditDescription).toBe(false);
            expect(await isEditStepNotFound(action)).toBe(true);
            expect(bulkSave({[actionsKey('memberSelfDM')]: toActions(action)}, PARTIAL_CARD)).toBe(0);
        });
    });
});

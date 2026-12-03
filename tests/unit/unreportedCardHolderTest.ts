import {renderHook} from '@testing-library/react-native';

import useShowNotFoundPageInIOUStep from '@hooks/useShowNotFoundPageInIOUStep';

import {updateMultipleMoneyRequests} from '@libs/actions/IOU/BulkEdit';
import {changeTransactionsReport} from '@libs/actions/Transaction';
import * as API from '@libs/API';
import {canEditFieldOfMoneyRequest, canEditMoneyRequest, canEditMultipleTransactions} from '@libs/ReportUtils';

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

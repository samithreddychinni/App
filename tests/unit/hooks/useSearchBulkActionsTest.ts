import {act, renderHook, waitFor} from '@testing-library/react-native';

import {ModalActions} from '@components/Modal/Global/ModalContext';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import type {TransactionListItemType} from '@components/Search/SearchList/ListItem/types';
import {mapTransactionItemToSelectedEntry} from '@components/Search/selectionBuilders';
import type {SearchQueryJSON, SelectedReports, SelectedTransactions} from '@components/Search/types';

import useSearchBulkActions from '@hooks/useSearchBulkActions';

import {unholdRequest} from '@libs/actions/IOU/Hold';
import {approveMoneyRequest} from '@libs/actions/IOU/ReportWorkflow';
import {openReport} from '@libs/actions/Report';
import {
    exportSearchItemsToCSV,
    getExportTemplates,
    queueBulkApproveReports,
    queueBulkDeleteExpenses,
    queueBulkDeleteReports,
    queueBulkSubmitReports,
    queueBulkExpenseAction,
    queueExportSearchItemsToCSV,
    queueExportSearchWithTemplate,
    submitMoneyRequestOnSearch,
} from '@libs/actions/Search';
import type * as SearchActions from '@libs/actions/Search';
import initSplitExpense from '@libs/actions/SplitExpenses';
import Navigation from '@libs/Navigation/Navigation';
import type * as NetworkState from '@libs/NetworkState';
import {buildOptimisticExportIntegrationAction} from '@libs/ReportUtils';
import type * as SearchUIUtils from '@libs/SearchUIUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';
import type {Card, ReportAction, Transaction} from '@src/types/onyx';

import Onyx from 'react-native-onyx';

import createRandomTransaction from '../../utils/collections/transaction';
import createMock from '../../utils/createMock';
import waitForBatchedUpdates from '../../utils/waitForBatchedUpdates';

const mockQueueExportSearchItemsToCSV = jest.mocked(queueExportSearchItemsToCSV);
const mockQueueExportSearchWithTemplate = jest.mocked(queueExportSearchWithTemplate);
const mockExportSearchItemsToCSV = jest.mocked(exportSearchItemsToCSV);
const mockGetExportTemplates = jest.mocked(getExportTemplates);
const mockUnholdRequest = jest.mocked(unholdRequest);

jest.mock('@libs/actions/Export', () => ({
    clearExportDownload: jest.fn(),
}));

jest.mock('@libs/actions/Search', () => ({
    // The hook and shouldShowDeleteOption resolve report actions through this helper, so the real implementation has to stay available
    getReportActionsFromSearchSnapshot: jest.requireActual<typeof SearchActions>('@libs/actions/Search').getReportActionsFromSearchSnapshot,
    getReportFromSearchSnapshot: jest.requireActual<typeof SearchActions>('@libs/actions/Search').getReportFromSearchSnapshot,
    getPolicyFromSearchSnapshot: jest.requireActual<typeof SearchActions>('@libs/actions/Search').getPolicyFromSearchSnapshot,
    getExportTemplates: jest.fn(() => ({customTemplates: [], defaultTemplates: []})),
    exportSearchItemsToCSV: jest.fn(),
    queueExportSearchItemsToCSV: jest.fn(() => 'mock-export-id'),
    queueExportSearchWithTemplate: jest.fn(() => 'mock-template-export-id'),
    queueBulkApproveReports: jest.fn(),
    queueBulkSubmitReports: jest.fn(),
    queueBulkExpenseAction: jest.fn(),
    queueBulkDeleteExpenses: jest.fn(),
    queueBulkDeleteReports: jest.fn(),
    getSearchApproveOnyxData: jest.fn(() => ({})),
    getSearchPayOnyxData: jest.fn(() => ({})),
    bulkDeleteReports: jest.fn(),
    getLastPolicyBankAccountID: jest.fn(),
    getLastPolicyPaymentMethod: jest.fn(),
    getPayMoneyOnSearchInvoiceParams: jest.fn(),
    getPayOption: jest.fn(() => ({shouldEnableBulkPayOption: false, isFirstTimePayment: false})),
    getReportType: jest.fn(),
    getTotalFormattedAmount: jest.fn(() => ''),
    isCurrencySupportWalletBulkPay: jest.fn(() => false),
    openSearchCardFiltersPage: jest.fn(),
    payMoneyRequestOnSearch: jest.fn(),
    submitMoneyRequestOnSearch: jest.fn(),
    unholdMoneyRequestOnSearch: jest.fn(),
}));

jest.mock('@libs/actions/IOU/Hold', () => ({
    unholdRequest: jest.fn(),
}));

jest.mock('@libs/actions/IOU/ReportWorkflow', () => ({
    approveMoneyRequest: jest.fn(),
}));

jest.mock('@libs/actions/MergeTransaction', () => ({
    setupMergeTransactionDataAndNavigate: jest.fn(),
}));

jest.mock('@libs/actions/SplitExpenses.ts', () => ({
    __esModule: true,
    default: jest.fn(),
}));

jest.mock('@libs/actions/Report', () => ({
    deleteAppReport: jest.fn(),
    exportReportToPDF: jest.fn(),
    markAsManuallyExported: jest.fn(),
    moveIOUReportToPolicy: jest.fn(),
    moveIOUReportToPolicyAndInviteSubmitter: jest.fn(),
    openReport: jest.fn(),
}));

jest.mock('@libs/actions/User', () => ({
    setNameValuePair: jest.fn(),
}));

jest.mock('@libs/actions/PaymentMethods', () => ({
    ...jest.requireActual<Record<string, unknown>>('@libs/actions/PaymentMethods'),
    openPaymentMethods: jest.fn(),
}));

jest.mock('@libs/Navigation/Navigation', () => ({
    navigate: jest.fn(),
    getActiveRoute: jest.fn(() => '/test'),
    navigationRef: {getCurrentRoute: jest.fn(() => undefined)},
}));

const mockTranslate = jest.fn((key: string) => key);
const mockLocaleCompare = jest.fn((a: string, b: string) => a && b);
const mockFormatPhoneNumber = jest.fn((phone: string) => phone);

jest.mock('@hooks/useLocalize', () => ({
    __esModule: true,
    default: () => ({
        translate: mockTranslate,
        localeCompare: mockLocaleCompare,
        formatPhoneNumber: mockFormatPhoneNumber,
    }),
}));

jest.mock('@hooks/useThemeStyles', () => ({
    __esModule: true,
    default: () => ({colorMuted: {}, fontWeightNormal: {}, textWrap: {}}),
}));

jest.mock('@hooks/useTheme', () => ({
    __esModule: true,
    default: () => ({icon: ''}),
}));

let mockAreStrictPolicyRulesEnabled = false;
let mockIsLoadingSecurityGroup = false;
jest.mock('@hooks/useStrictPolicyRules', () => ({
    __esModule: true,
    default: () => ({areStrictPolicyRulesEnabled: mockAreStrictPolicyRulesEnabled, isLoadingSecurityGroup: mockIsLoadingSecurityGroup}),
}));

let mockIsOffline = false;
jest.mock('@hooks/useNetwork', () => ({
    __esModule: true,
    default: () => ({isOffline: mockIsOffline}),
}));

let mockIsNetworkOffline = false;
jest.mock('@libs/NetworkState', () => ({
    ...jest.requireActual<typeof NetworkState>('@libs/NetworkState'),
    getIsOffline: () => mockIsNetworkOffline,
}));

const mockShowDecisionModal = jest.fn();
jest.mock('@hooks/useDecisionModal', () => ({
    __esModule: true,
    default: () => ({showDecisionModal: mockShowDecisionModal}),
}));

jest.mock('@hooks/useEnvironment', () => ({
    __esModule: true,
    default: () => ({isProduction: false, isDevelopment: true, environment: 'development'}),
}));

let mockIsDelegateAccessRestricted = false;
const mockShowDelegateNoAccessModal = jest.fn();
let mockIsAccountLocked = false;
const mockShowLockedAccountModal = jest.fn();

jest.mock('@components/DelegateNoAccessModalProvider', () => ({
    useDelegateNoAccessState: () => ({isDelegateAccessRestricted: mockIsDelegateAccessRestricted}),
    useDelegateNoAccessActions: () => ({showDelegateNoAccessModal: mockShowDelegateNoAccessModal}),
}));

let mockCanDeleteAnyLoadedItem = true;
jest.mock('@libs/SearchUIUtils', () => ({
    ...jest.requireActual<typeof SearchUIUtils>('@libs/SearchUIUtils'),
    canDeleteAnyLoadedItem: () => mockCanDeleteAnyLoadedItem,
}));

jest.mock('@components/LockedAccountModalProvider', () => ({
    useLockedAccountState: () => ({isAccountLocked: mockIsAccountLocked}),
    useLockedAccountActions: () => ({showLockedAccountModal: mockShowLockedAccountModal}),
}));

const mockShowConfirmModal = jest.fn();
jest.mock('@hooks/useConfirmModal', () => ({
    __esModule: true,
    default: () => ({showConfirmModal: mockShowConfirmModal}),
}));
jest.mock('@libs/showConfirmModalAfterMoreMenuDismiss', () => ({
    __esModule: true,
    default: (showConfirmModal: (options: unknown) => Promise<unknown>, options: unknown) => showConfirmModal(options),
}));

let mockEnabledBetas: string[] = [];
jest.mock('@hooks/usePermissions', () => ({
    __esModule: true,
    default: () => ({isBetaEnabled: (beta: string) => mockEnabledBetas.includes(beta), isBetaEnabledOrUnknown: (beta: string) => mockEnabledBetas.includes(beta)}),
}));

let mockSelfDMReport: {reportID: string; type: string; chatType: string} | undefined;
jest.mock('@hooks/useSelfDMReport', () => ({
    __esModule: true,
    default: () => mockSelfDMReport,
}));

jest.mock('@hooks/useBulkPayOptions', () => ({
    __esModule: true,
    default: () => ({bulkPayButtonOptions: [], latestBankItems: []}),
}));

jest.mock('@hooks/useDefaultExpensePolicy', () => ({
    __esModule: true,
    default: () => undefined,
}));

jest.mock('@hooks/usePolicyForMovingExpenses', () => ({
    __esModule: true,
    default: () => ({policyForMovingExpensesID: undefined}),
}));

jest.mock('@hooks/usePaymentContext', () => ({
    __esModule: true,
    default: () => ({
        activePolicyID: undefined,
        activePolicy: undefined,
        defaultWorkspaceName: undefined,
    }),
    PaymentContextProvider: ({children}: {children: unknown}) => children,
    useReportPaymentContext: () => ({}),
}));

const mockClearSelectedTransactions = jest.fn();
const mockSelectAllMatchingItems = jest.fn();
let mockSelectedTransactions: SelectedTransactions = {};
let mockExcludedTransactions: SelectedTransactions = {};
let mockSelectedReports: SelectedReports[] = [];
let mockAreAllMatchingItemsSelected = false;
let mockCurrentSearchResults: {search?: {type: string}; data?: Record<string, unknown>} | undefined;

jest.mock('@components/Search/SearchContext', () => ({
    useSearchSelectionContext: () => ({
        selectedTransactions: mockSelectedTransactions,
        excludedTransactions: mockExcludedTransactions,
        selectedReports: mockSelectedReports,
        areAllMatchingItemsSelected: mockAreAllMatchingItemsSelected,
    }),
    useSearchResultsContext: () => ({
        currentSearchResults: mockCurrentSearchResults,
    }),
    useSearchQueryContext: () => ({
        currentSearchKey: undefined,
    }),
    useSearchSelectionActions: () => ({
        clearSelectedTransactions: mockClearSelectedTransactions,
        selectAllMatchingItems: mockSelectAllMatchingItems,
    }),
}));

const CURRENT_USER_ACCOUNT_ID = 1;

jest.mock('@hooks/useCurrentUserPersonalDetails', () => ({
    __esModule: true,
    default: jest.fn(() => ({
        login: 'test@example.com',
        accountID: CURRENT_USER_ACCOUNT_ID,
        email: 'test@example.com',
    })),
}));

const baseQueryJSON: SearchQueryJSON = {
    inputQuery: 'type:expense status:all',
    hash: 12345,
    recentSearchHash: 12345,
    similarSearchHash: 12345,
    flatFilters: [],
    type: CONST.SEARCH.DATA_TYPES.EXPENSE,
    sortBy: CONST.SEARCH.TABLE_COLUMNS.DATE,
    sortOrder: CONST.SEARCH.SORT_ORDER.DESC,
    view: CONST.SEARCH.VIEW.TABLE,
    filters: {operator: CONST.SEARCH.SYNTAX_OPERATORS.AND, left: 'type', right: 'expense'},
};

const expenseReportQueryJSON: SearchQueryJSON = {
    ...baseQueryJSON,
    inputQuery: 'type:expense-report status:all',
    type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT,
    filters: {operator: CONST.SEARCH.SYNTAX_OPERATORS.AND, left: 'type', right: 'expense-report'},
};

const invoiceQueryJSON: SearchQueryJSON = {
    ...baseQueryJSON,
    inputQuery: 'type:invoice status:all',
    type: CONST.SEARCH.DATA_TYPES.INVOICE,
    filters: {operator: CONST.SEARCH.SYNTAX_OPERATORS.AND, left: 'type', right: 'invoice'},
};

const groupedExpenseQueryJSON: SearchQueryJSON = {
    ...baseQueryJSON,
    inputQuery: 'type:expense sortBy:groupMerchant sortOrder:asc groupBy:merchant',
    groupBy: CONST.SEARCH.GROUP_BY.MERCHANT,
    sortBy: CONST.SEARCH.TABLE_COLUMNS.GROUP_MERCHANT,
    sortOrder: CONST.SEARCH.SORT_ORDER.ASC,
};

function makeSelectedTransaction(overrides: Partial<SelectedTransactions[string]> = {}): SelectedTransactions[string] {
    return {
        isSelected: true,
        canReject: false,
        canHold: false,
        canSplit: false,
        hasBeenSplit: false,
        isHeld: false,
        canUnhold: false,
        action: CONST.SEARCH.ACTION_TYPES.VIEW,
        reportID: 'report1',
        policyID: 'policy1',
        amount: 100,
        displayAmount: 100,
        currency: 'USD',
        isFromOneTransactionReport: false,
        ...overrides,
    };
}

function makeSelectedReport(overrides: Partial<SelectedReports> = {}): SelectedReports {
    return {
        reportID: 'report1',
        policyID: 'policy1',
        action: CONST.SEARCH.ACTION_TYPES.VIEW,
        canPay: false,
        canApprove: false,
        canSubmit: false,
        canChangeApprover: false,
        canReject: false,
        total: 100,
        chatReportID: undefined,
        ...overrides,
    };
}

function hasSearchFlatFilters(value: unknown): value is {flatFilters: SearchQueryJSON['flatFilters']} {
    return typeof value === 'object' && value !== null && 'flatFilters' in value && Array.isArray(value.flatFilters);
}

function expectQueryToExcludeReport(jsonQuery: string | undefined, reportID: string) {
    const queryJSON: unknown = JSON.parse(jsonQuery ?? '{}');
    if (!hasSearchFlatFilters(queryJSON)) {
        throw new Error('Expected the queued query to contain flat filters');
    }
    expect(queryJSON.flatFilters).toContainEqual({
        key: CONST.SEARCH.SYNTAX_FILTER_KEYS.REPORT_ID,
        filters: [{operator: CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO, value: reportID}],
    });
}

/**
 * The export options take one of two shapes: normally they sit inside the Export entry's `subMenuItems`, but when
 * Export is the only bulk action available the dropdown opens straight onto them, so they sit at the top level of
 * `headerButtonsOptions` with the EXPORT value on each one.
 */
function getExportMenuItems(headerButtonsOptions: ReturnType<typeof useSearchBulkActions>['headerButtonsOptions']) {
    const exportOptions = headerButtonsOptions.filter((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.EXPORT);
    return exportOptions.at(0)?.subMenuItems ?? exportOptions;
}

describe('useSearchBulkActions - CSV export flow', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreStrictPolicyRulesEnabled = false;
        mockIsLoadingSecurityGroup = false;
        mockAreAllMatchingItemsSelected = false;
        await Onyx.clear();
        mockSelectedTransactions = {};
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it.each([
        [false, CURRENT_USER_ACCOUNT_ID, false, CONST.REPORT.STATUS_NUM.SUBMITTED, true],
        [true, CURRENT_USER_ACCOUNT_ID, false, CONST.REPORT.STATUS_NUM.SUBMITTED, false],
        [false, 2, false, CONST.REPORT.STATUS_NUM.SUBMITTED, false],
        [true, 2, true, CONST.REPORT.STATUS_NUM.SUBMITTED, true],
        [false, CURRENT_USER_ACCOUNT_ID, false, CONST.REPORT.STATUS_NUM.APPROVED, false],
        [false, CURRENT_USER_ACCOUNT_ID, false, CONST.REPORT.STATUS_NUM.SUBMITTED, false, true],
        [false, CURRENT_USER_ACCOUNT_ID, true, CONST.REPORT.STATUS_NUM.SUBMITTED, true, true],
    ])('change approver visibility: enforcement=%s, manager=%s, admin=%s, status=%s', (enforcement, managerID, canChangeApprover, statusNum, expected, isLoadingSecurityGroup = false) => {
        // Given a selected report on a workspace where the user may or may not be an admin.
        mockAreStrictPolicyRulesEnabled = enforcement;
        mockIsLoadingSecurityGroup = isLoadingSecurityGroup;
        mockSelectedTransactions = {transaction1: makeSelectedTransaction()};
        mockSelectedReports = [
            {
                reportID: 'report1',
                policyID: 'policy1',
                chatReportID: 'chat1',
                action: CONST.SEARCH.ACTION_TYPES.VIEW,
                canPay: false,
                canApprove: false,
                canSubmit: false,
                canChangeApprover,
                canReject: false,
                managerID,
                total: 100,
            },
        ];
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.REPORT}report1`]: {
                    reportID: 'report1',
                    policyID: 'policy1',
                    type: CONST.REPORT.TYPE.EXPENSE,
                    stateNum: CONST.REPORT.STATE_NUM.SUBMITTED,
                    statusNum,
                    managerID,
                },
                [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {
                    id: 'policy1',
                    role: canChangeApprover ? CONST.POLICY.ROLE.ADMIN : CONST.POLICY.ROLE.USER,
                    approvalMode: CONST.POLICY.APPROVAL_MODE.BASIC,
                },
            },
        };

        // When the bulk action menu is rendered from search snapshot data.
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then the menu respects assignment and enforcement while preserving admin capabilities.
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_APPROVER)).toBe(expected);
    });

    it('hides change approver from a current approver on a dynamic external workflow', () => {
        // Given a member who is the current approver of a report on a dynamic external workflow, without the admin capability
        mockSelectedTransactions = {transaction1: makeSelectedTransaction()};
        mockSelectedReports = [
            {
                reportID: 'report1',
                policyID: 'policy1',
                chatReportID: 'chat1',
                action: CONST.SEARCH.ACTION_TYPES.VIEW,
                canPay: false,
                canApprove: false,
                canSubmit: false,
                canChangeApprover: false,
                canReject: false,
                managerID: CURRENT_USER_ACCOUNT_ID,
                total: 100,
            },
        ];
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.REPORT}report1`]: {
                    reportID: 'report1',
                    policyID: 'policy1',
                    type: CONST.REPORT.TYPE.EXPENSE,
                    stateNum: CONST.REPORT.STATE_NUM.SUBMITTED,
                    statusNum: CONST.REPORT.STATUS_NUM.SUBMITTED,
                    managerID: CURRENT_USER_ACCOUNT_ID,
                },
                [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {
                    id: 'policy1',
                    approvalMode: CONST.POLICY.APPROVAL_MODE.DYNAMICEXTERNAL,
                },
            },
        };

        // When the bulk action menu is rendered from search snapshot data
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then the action is hidden, because the workflow picks the next approver and a member's only change is a reassignment
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_APPROVER)).toBe(false);
    });

    it.each([
        {isFirstPolicyDEW: true, secondHasAdminCapability: false, expected: false},
        {isFirstPolicyDEW: false, secondHasAdminCapability: false, expected: true},
        {isFirstPolicyDEW: true, secondHasAdminCapability: true, expected: true},
    ])('requires a shared action with DEW=$isFirstPolicyDEW and second admin capability=$secondHasAdminCapability', ({isFirstPolicyDEW, secondHasAdminCapability, expected}) => {
        // Given an admin's report and a report whose only action may be member reassignment
        mockSelectedTransactions = {transaction1: makeSelectedTransaction(), transaction2: makeSelectedTransaction({reportID: 'report2', policyID: 'policy2'})};
        mockSelectedReports = [makeSelectedReport({canChangeApprover: true}), makeSelectedReport({reportID: 'report2', policyID: 'policy2', canChangeApprover: secondHasAdminCapability})];
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.REPORT}report1`]: {
                    reportID: 'report1',
                    policyID: 'policy1',
                    type: CONST.REPORT.TYPE.EXPENSE,
                    stateNum: CONST.REPORT.STATE_NUM.SUBMITTED,
                    statusNum: CONST.REPORT.STATUS_NUM.SUBMITTED,
                    managerID: CURRENT_USER_ACCOUNT_ID,
                },
                [`${ONYXKEYS.COLLECTION.REPORT}report2`]: {
                    reportID: 'report2',
                    policyID: 'policy2',
                    type: CONST.REPORT.TYPE.EXPENSE,
                    stateNum: CONST.REPORT.STATE_NUM.SUBMITTED,
                    statusNum: CONST.REPORT.STATUS_NUM.SUBMITTED,
                    managerID: CURRENT_USER_ACCOUNT_ID,
                },
                [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {
                    id: 'policy1',
                    role: CONST.POLICY.ROLE.ADMIN,
                    approvalMode: isFirstPolicyDEW ? CONST.POLICY.APPROVAL_MODE.DYNAMICEXTERNAL : CONST.POLICY.APPROVAL_MODE.BASIC,
                },
                [`${ONYXKEYS.COLLECTION.POLICY}policy2`]: {
                    id: 'policy2',
                    role: secondHasAdminCapability ? CONST.POLICY.ROLE.ADMIN : CONST.POLICY.ROLE.USER,
                    approvalMode: CONST.POLICY.APPROVAL_MODE.BASIC,
                },
            },
        };

        // When the bulk menu computes the actions available to the selection
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then bypass-only and reassign-only reports cannot open an empty picker, while shared actions remain available
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_APPROVER)).toBe(expected);
    });

    it.each([
        {approvalMode: CONST.POLICY.APPROVAL_MODE.BASIC, preventSelfApproval: true},
        {approvalMode: CONST.POLICY.APPROVAL_MODE.DYNAMICEXTERNAL, preventSelfApproval: false},
    ])(
        'uses the live workspace settings instead of the selection flag: approvalMode=$approvalMode, preventSelfApproval=$preventSelfApproval',
        async ({approvalMode, preventSelfApproval}) => {
            // Given an admin's own report selected while Prevent self-approvals was on for a dynamic external workflow, so its
            // selection flag says Change approver is unavailable, and then the workspace switched workflows or turned the setting off
            mockSelectedTransactions = {transaction1: makeSelectedTransaction()};
            mockSelectedReports = [makeSelectedReport({canChangeApprover: false})];
            mockCurrentSearchResults = {
                search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
                data: {
                    [`${ONYXKEYS.COLLECTION.REPORT}report1`]: {
                        reportID: 'report1',
                        policyID: 'policy1',
                        type: CONST.REPORT.TYPE.EXPENSE,
                        stateNum: CONST.REPORT.STATE_NUM.SUBMITTED,
                        statusNum: CONST.REPORT.STATUS_NUM.SUBMITTED,
                        ownerAccountID: CURRENT_USER_ACCOUNT_ID,
                        managerID: 2,
                    },
                    [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {
                        id: 'policy1',
                        role: CONST.POLICY.ROLE.ADMIN,
                        approvalMode: CONST.POLICY.APPROVAL_MODE.DYNAMICEXTERNAL,
                        preventSelfApproval: true,
                    },
                },
            };
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, {
                id: 'policy1',
                role: CONST.POLICY.ROLE.ADMIN,
                approvalMode,
                preventSelfApproval,
            });
            await waitForBatchedUpdates();

            // When the bulk action menu is rendered
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});
            await waitForBatchedUpdates();

            // Then Change approver is offered without waiting for Search to refresh, because Add approver or Bypass is available again
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_APPROVER)).toBe(true);
        },
    );

    it('uses the unreported-expenses warning for a single expense report', async () => {
        // Given a single selected expense report
        mockSelectedTransactions = {report1: makeSelectedTransaction()};

        // When the bulk actions are created for an expense-report search
        renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then the report deletion prompt explains that its expenses become unreported
        await waitFor(() => {
            expect(mockTranslate).toHaveBeenCalledWith('iou.deleteExpenseReportConfirmation');
        });
    });

    it('uses the generic report confirmation for a single invoice', async () => {
        // Given a single selected invoice
        mockSelectedTransactions = {report1: makeSelectedTransaction()};

        // When the bulk actions are created for an invoice search
        renderHook(() => useSearchBulkActions({queryJSON: invoiceQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then the report deletion prompt does not claim that expenses become unreported
        await waitFor(() => {
            expect(mockTranslate).toHaveBeenCalledWith('iou.deleteReportConfirmation', {count: 1});
        });
        expect(mockTranslate).not.toHaveBeenCalledWith('iou.deleteExpenseReportConfirmation');
    });

    it('handleBasicExport with select-all tracks the export', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {tx2: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;
        expect(onSelected).toBeDefined();

        await act(async () => {
            onSelected?.();
        });

        expect(mockQueueExportSearchItemsToCSV).toHaveBeenCalled();
        expect(mockQueueExportSearchItemsToCSV).toHaveBeenCalledWith(expect.objectContaining({excludedTransactionIDList: ['tx2']}));
    });

    it('exports excluded unloaded groups in a groups-only export as query filters', async () => {
        const excludedGroupKey = `${CONST.SEARCH.GROUP_PREFIX}123` as const;
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {[excludedGroupKey]: makeSelectedTransaction(), tx2: makeSelectedTransaction()};
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {
                [excludedGroupKey]: {merchant: 'Excluded merchant', count: 3, total: 300, currency: 'USD'},
            },
        };

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;

        await act(async () => {
            onSelected?.();
        });

        const exportPayload = mockQueueExportSearchItemsToCSV.mock.calls.at(-1)?.at(0);
        expect(exportPayload?.excludedTransactionIDList).toEqual(['tx2']);
        expect(exportPayload?.jsonQuery).toContain('Excluded merchant');
        expect(exportPayload?.jsonQuery).toContain(`"operator":"${CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO}"`);
        expect(exportPayload?.jsonQuery).not.toContain('group_123');

        // When the same exclusions are exported as summaries only.
        await act(async () => {
            getExportMenuItems(result.current.headerButtonsOptions)
                .find((item) => item.text === 'export.currentViewGroupsOnly')
                ?.onSelected?.();
        });

        // Then both the summary-only flag and exclusions reach the queued export.
        expect(mockQueueExportSearchItemsToCSV).toHaveBeenLastCalledWith(
            expect.objectContaining({isGroupsOnly: true, excludedTransactionIDList: ['tx2'], jsonQuery: exportPayload?.jsonQuery}),
        );
    });

    it('exports a selected merchant group with an exact merchant match', async () => {
        // Given a merchant-grouped search where the user ticked the "Amazon" group, so its loaded child is stamped with the group key
        const merchantGroupKey = `${CONST.SEARCH.GROUP_PREFIX}123` as const;
        mockSelectedTransactions = {tx1: makeSelectedTransaction({groupKey: merchantGroupKey, isSelectedViaGroup: true})};
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {
                [merchantGroupKey]: {merchant: 'Amazon', count: 3, total: 300, currency: 'USD'},
            },
        };

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // When the user exports the current view of that group selection
        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;

        await act(async () => {
            onSelected?.();
        });

        // Then the backend receives the merchant filter as `eq`, because a `contains` match on "Amazon" would also
        // export "Amazon Marketplace" expenses that are not in the selected group
        const [exportPayload] = mockExportSearchItemsToCSV.mock.calls.at(-1) ?? [];
        expect(exportPayload?.isGroupExport).toBe(true);
        expect(exportPayload?.jsonQuery).toContain(`"operator":"${CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO}","left":"${CONST.SEARCH.SYNTAX_FILTER_KEYS.MERCHANT}","right":"Amazon"`);
        expect(exportPayload?.jsonQuery).not.toContain(`"operator":"${CONST.SEARCH.SYNTAX_OPERATORS.CONTAINS}"`);
    });

    it('preserves excluded group negations when the query already filters the grouped field', async () => {
        const firstExcludedGroupKey = `${CONST.SEARCH.GROUP_PREFIX}123` as const;
        const secondExcludedGroupKey = `${CONST.SEARCH.GROUP_PREFIX}456` as const;
        const filteredGroupedExpenseQueryJSON: SearchQueryJSON = {
            ...groupedExpenseQueryJSON,
            inputQuery: 'type:expense sortBy:groupCategory sortOrder:asc groupBy:category category:Meals,Travel,Lodging',
            groupBy: CONST.SEARCH.GROUP_BY.CATEGORY,
            sortBy: CONST.SEARCH.TABLE_COLUMNS.GROUP_CATEGORY,
            flatFilters: [
                {
                    key: CONST.SEARCH.SYNTAX_FILTER_KEYS.CATEGORY,
                    filters: [
                        {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Meals'},
                        {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Travel'},
                        {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Lodging'},
                    ],
                },
            ],
        };
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {
            [firstExcludedGroupKey]: makeSelectedTransaction(),
            [secondExcludedGroupKey]: makeSelectedTransaction(),
        };
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {
                [firstExcludedGroupKey]: {category: 'Meals', count: 3, total: 300, currency: 'USD'},
                [secondExcludedGroupKey]: {category: 'Travel', count: 2, total: 200, currency: 'USD'},
            },
        };

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: filteredGroupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;

        await act(async () => {
            onSelected?.();
        });

        const exportPayload = mockQueueExportSearchItemsToCSV.mock.calls.at(-1)?.at(0);
        const exportQueryJSON: unknown = JSON.parse(exportPayload?.jsonQuery ?? '{}');
        if (!hasSearchFlatFilters(exportQueryJSON)) {
            throw new Error('Expected the exported query to contain flat filters');
        }
        const categoryFilters = exportQueryJSON.flatFilters.filter((filter) => filter.key === CONST.SEARCH.SYNTAX_FILTER_KEYS.CATEGORY).flatMap((filter) => filter.filters);
        const includedCategoryFilters = categoryFilters.filter((filter) => filter.operator === CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO);
        const excludedCategoryFilters = categoryFilters.filter((filter) => filter.operator === CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO);
        expect(includedCategoryFilters).toEqual(
            expect.arrayContaining([
                {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Meals'},
                {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Travel'},
                {operator: CONST.SEARCH.SYNTAX_OPERATORS.EQUAL_TO, value: 'Lodging'},
            ]),
        );
        expect(excludedCategoryFilters).toEqual([
            {operator: CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO, value: 'Meals'},
            {operator: CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO, value: 'Travel'},
        ]);
    });

    it('does not export when an excluded group cannot be resolved', async () => {
        const excludedGroupKey = `${CONST.SEARCH.GROUP_PREFIX}123` as const;
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {[excludedGroupKey]: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;

        await act(async () => {
            onSelected?.();
        });

        expect(mockQueueExportSearchItemsToCSV).not.toHaveBeenCalled();
    });

    it('keeps export available when every loaded transaction is excluded from an all-matching selection', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {};
        mockExcludedTransactions = {tx1: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.EXPORT)).toBe(true);
        });
    });

    it('keeps expense-report export available when unloaded matching reports remain selected', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {};
        mockExcludedTransactions = {tx1: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.EXPORT)).toBe(true);
        });
    });

    it('excludes a deselected report from an all-matching expense-report export query', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction({reportID: 'report1'})};
        mockExcludedTransactions = {tx2: makeSelectedTransaction({reportID: 'report2'})};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const onSelected = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text === 'export.currentView')?.onSelected;

        await act(async () => {
            onSelected?.();
        });

        const exportPayload = mockQueueExportSearchItemsToCSV.mock.calls.at(-1)?.at(0);
        expect(exportPayload).toBeDefined();
        expect(exportPayload).not.toHaveProperty('excludedTransactionIDList');
        expect(exportPayload?.jsonQuery).toContain('-reportID:report2');
        const exportQueryJSON: unknown = JSON.parse(exportPayload?.jsonQuery ?? '{}');
        if (!hasSearchFlatFilters(exportQueryJSON)) {
            throw new Error('Expected the exported query to contain flat filters');
        }
        expect(exportQueryJSON.flatFilters).toContainEqual({
            key: CONST.SEARCH.SYNTAX_FILTER_KEYS.REPORT_ID,
            filters: [{operator: CONST.SEARCH.SYNTAX_OPERATORS.NOT_EQUAL_TO, value: 'report2'}],
        });
    });

    it('does not crash when selected reports remain while the snapshot has no data', async () => {
        // Given a report is still selected while a new search's snapshot only has `search` (its optimistic loading state),
        // because the selection is cleared from an effect that runs after this render
        mockSelectedTransactions = {tx1: makeSelectedTransaction({reportID: 'report1'})};
        mockSelectedReports = [
            {
                reportID: 'report1',
                policyID: 'policy1',
                action: CONST.SEARCH.ACTION_TYPES.VIEW,
                canPay: false,
                canApprove: false,
                canSubmit: false,
                canChangeApprover: false,
                canReject: false,
                total: 100,
                chatReportID: undefined,
            },
        ];
        mockCurrentSearchResults = {search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT}};

        // When the bulk actions are created for an expense-report search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then the hook renders its options instead of throwing, and Merge stays hidden until the results load
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.MERGE_REPORTS)).toBe(false);
    });

    it.each([
        {queryJSON: baseQueryJSON, selectionCount: 1},
        {queryJSON: baseQueryJSON, selectionCount: 2},
        {queryJSON: expenseReportQueryJSON, selectionCount: 1},
        {queryJSON: expenseReportQueryJSON, selectionCount: 2},
    ])('renders $queryJSON.type bulk actions for $selectionCount selections without search metadata', async ({queryJSON, selectionCount}) => {
        // Given expense edits can create snapshot data before search metadata exists
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        if (selectionCount === 2) {
            mockSelectedTransactions.tx2 = makeSelectedTransaction();
        }
        if (queryJSON.type === CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT) {
            mockSelectedReports = [makeSelectedReport()];
        }
        mockCurrentSearchResults = {data: {}};

        // When selection renders bulk actions before a complete snapshot has loaded
        const {result, rerender} = renderHook(() => useSearchBulkActions({queryJSON}), {wrapper: OnyxListItemProvider});

        // Then query-based actions remain available instead of crashing on missing metadata
        await waitFor(() => {
            expect(getExportMenuItems(result.current.headerButtonsOptions).some((option) => option.text === 'export.currentView')).toBe(true);
        });
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DOWNLOAD_PDF)).toBe(
            queryJSON.type === CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT,
        );

        // When current results disappear, the hook can reuse the previously cached partial snapshot
        mockCurrentSearchResults = undefined;
        rerender({});

        // Then the cached snapshot is also safe to use while results are unavailable
        expect(getExportMenuItems(result.current.headerButtonsOptions).some((option) => option.text === 'export.currentView')).toBe(true);

        // When complete metadata arrives, normal action rendering resumes
        mockCurrentSearchResults = {search: {type: queryJSON.type}, data: {}};
        rerender({});

        // Then complete snapshots retain the same query-based actions
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DOWNLOAD_PDF)).toBe(
            queryJSON.type === CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT,
        );
    });

    it.each([
        {description: 'falls back to the query when metadata is missing', search: undefined, queryJSON: expenseReportQueryJSON},
        {description: 'prefers snapshot metadata over the query', search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT}, queryJSON: baseQueryJSON},
    ])('current-view export $description', async ({search, queryJSON}) => {
        // Given export needs the report column definitions from either the snapshot or its query fallback
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockCurrentSearchResults = {search, data: {}};
        const {result} = renderHook(() => useSearchBulkActions({queryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(getExportMenuItems(result.current.headerButtonsOptions).some((option) => option.text === 'export.currentView')).toBe(true);
        });

        // When the current-view export builds its column labels
        await act(async () => {
            getExportMenuItems(result.current.headerButtonsOptions)
                .find((option) => option.text === 'export.currentView')
                ?.onSelected?.();
        });

        // Then report columns prove the resolved search type was used, not the default expense type
        expect(mockExportSearchItemsToCSV.mock.calls.at(-1)?.[0]?.exportColumnLabels).toContain(`"${CONST.SEARCH.TABLE_COLUMNS.TITLE}":`);
    });

    it('handleBasicExport with manual selection does not track any export', async () => {
        mockAreAllMatchingItemsSelected = false;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        expect(mockQueueExportSearchItemsToCSV).not.toHaveBeenCalled();
    });

    it('beginExportWithTemplate tracks the export', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockGetExportTemplates.mockReturnValue({
            customTemplates: [{name: 'Custom template', templateName: 'custom-template', type: 'csv', policyID: undefined, description: ''}],
            defaultTemplates: [],
        });

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const templateSubItem = getExportMenuItems(result.current.headerButtonsOptions).find((item) => item.text !== 'export.basicExport' && item.text !== 'export.currentView');

        expect(templateSubItem).toBeDefined();
        act(() => {
            templateSubItem?.onSelected?.();
        });

        expect(mockQueueExportSearchWithTemplate).toHaveBeenCalled();
    });

    it('hides template exports when an all-matching expense selection has exclusions', async () => {
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {tx2: makeSelectedTransaction()};
        mockGetExportTemplates.mockReturnValue({
            customTemplates: [{name: 'Custom template', templateName: 'custom-template', type: 'csv', policyID: undefined, description: ''}],
            defaultTemplates: [
                {name: 'Default template', templateName: 'default-template', type: 'csv', policyID: undefined, description: ''},
                {
                    name: 'export.basicExport',
                    templateName: CONST.REPORT.EXPORT_OPTIONS.DOWNLOAD_CSV,
                    type: 'csv',
                    policyID: undefined,
                    description: '',
                },
            ],
        });

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        const exportItems = getExportMenuItems(result.current.headerButtonsOptions);

        expect(exportItems.some((item) => item.text === 'Custom template')).toBe(false);
        expect(exportItems.some((item) => item.text === 'Default template')).toBe(false);
        expect(exportItems.some((item) => item.text === 'export.currentView')).toBe(true);
        expect(exportItems.some((item) => item.text === 'export.basicExport')).toBe(true);
    });

    describe('bulk unhold', () => {
        it('calls unholdRequest with the live Onyx transaction instead of the stale selection snapshot', async () => {
            const transactionID = 'tx1';
            const liveTransaction = createRandomTransaction(1);
            const staleSnapshotTransaction = createRandomTransaction(2);
            liveTransaction.transactionID = transactionID;
            liveTransaction.merchant = 'Live Onyx merchant';
            staleSnapshotTransaction.transactionID = transactionID;
            staleSnapshotTransaction.merchant = 'Stale snapshot merchant';

            await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}${transactionID}`, liveTransaction);

            mockSelectedTransactions = {
                [transactionID]: makeSelectedTransaction({
                    canUnhold: true,
                    policyID: undefined,
                    transaction: staleSnapshotTransaction,
                    reportAction: createMock<ReportAction>({childReportID: 'childReport1'}),
                }),
            };

            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            await waitFor(() => {
                expect(result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBeDefined();
            });

            act(() => {
                result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)?.onSelected?.();
            });

            expect(mockUnholdRequest).toHaveBeenCalledWith(
                expect.objectContaining({
                    transactionID,
                    transaction: expect.objectContaining({transactionID, merchant: 'Live Onyx merchant'}),
                    reportID: 'childReport1',
                }),
            );
        });

        it('shows the unhold option offline and removes the hold from every selected expense optimistically', async () => {
            // Given the user is offline with two held expenses selected that they can unhold
            mockIsOffline = true;
            mockSelectedTransactions = {
                tx1: makeSelectedTransaction({
                    canUnhold: true,
                    isHeld: true,
                    policyID: undefined,
                    reportAction: createMock<ReportAction>({childReportID: 'childReport1'}),
                }),
                tx2: makeSelectedTransaction({
                    canUnhold: true,
                    isHeld: true,
                    policyID: undefined,
                    reportAction: createMock<ReportAction>({childReportID: 'childReport2'}),
                }),
            };

            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            // Then the unhold option is offered, because unholdRequest works offline with optimistic data
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBeDefined();
            });

            // When the user selects it
            act(() => {
                result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)?.onSelected?.();
            });

            // Then each expense is unheld with the offline flag, and the offline modal is not shown
            expect(mockUnholdRequest).toHaveBeenCalledTimes(2);
            expect(mockUnholdRequest).toHaveBeenCalledWith(expect.objectContaining({transactionID: 'tx1', reportID: 'childReport1', isOffline: true}));
            expect(mockUnholdRequest).toHaveBeenCalledWith(expect.objectContaining({transactionID: 'tx2', reportID: 'childReport2', isOffline: true}));
            expect(mockShowDecisionModal).not.toHaveBeenCalled();
        });
    });

    describe('bulk move', () => {
        function makeUnreportedCardExpense(transactionID: string, cardID: number) {
            const transaction = createRandomTransaction(Number(transactionID.replace('tx', '')));
            transaction.transactionID = transactionID;
            transaction.reportID = CONST.REPORT.UNREPORTED_REPORT_ID;
            transaction.cardID = cardID;
            return makeSelectedTransaction({reportID: CONST.REPORT.UNREPORTED_REPORT_ID, policyID: undefined, transaction});
        }

        it('offers Move expenses for several unreported card expenses that belong to the same cardholder', async () => {
            // Given the user's own card, and two unreported expenses on it that have no money request action in the snapshot
            const cardID = 101;
            await Onyx.merge(ONYXKEYS.CARD_LIST, {[cardID]: createMock<Card>({cardID, accountID: CURRENT_USER_ACCOUNT_ID})});
            mockSelectedTransactions = {
                tx1: makeUnreportedCardExpense('tx1', cardID),
                tx2: makeUnreportedCardExpense('tx2', cardID),
            };

            // When the bulk actions are created for the Expenses search
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            // Then the owner resolves through the card and Move expenses is offered
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_REPORT)).toBeDefined();
            });
        });

        it('hides Move expenses for several unreported expenses whose owner cannot be resolved', async () => {
            // Given two unreported expenses on a card the user cannot see, with no money request action in the snapshot
            mockSelectedTransactions = {
                tx1: makeUnreportedCardExpense('tx1', 202),
                tx2: makeUnreportedCardExpense('tx2', 202),
            };

            // When the bulk actions are created for the Expenses search
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            // Then Move expenses stays hidden, because the expenses could belong to different submitters
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
            });
            expect(result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_REPORT)).toBeUndefined();
        });

        it.each([
            ['offers', CONST.REPORT.STATE_NUM.OPEN, CONST.REPORT.STATUS_NUM.OPEN, true],
            ['hides', CONST.REPORT.STATE_NUM.APPROVED, CONST.REPORT.STATUS_NUM.APPROVED, false],
        ])('%s Move expenses for the user own expense on a report with state %s', async (_label, stateNum, statusNum, isMoveOffered) => {
            // Given the user's own expense on a workspace expense report, so whether it can move depends on the report's state
            const report = {
                reportID: 'report1',
                policyID: 'policy1',
                type: CONST.REPORT.TYPE.EXPENSE,
                ownerAccountID: CURRENT_USER_ACCOUNT_ID,
                stateNum,
                statusNum,
            };
            const transaction = createRandomTransaction(1);
            transaction.transactionID = 'tx1';
            transaction.reportID = report.reportID;
            mockSelectedTransactions = {tx1: makeSelectedTransaction({transaction, report})};
            mockCurrentSearchResults = {
                search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
                data: {
                    [`${ONYXKEYS.COLLECTION.REPORT}report1`]: report,
                    [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {id: 'policy1', type: CONST.POLICY.TYPE.TEAM, role: CONST.POLICY.ROLE.ADMIN},
                },
            };

            // When the bulk actions are created for the Expenses search
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            // Then Move expenses follows the report: offered while it is open, hidden once it is approved
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
            });
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_REPORT)).toBe(isMoveOffered);
        });

        it('hides Move expenses for an expense on a report that only the search snapshot knows is archived', async () => {
            // Given the user's own expense on an open report whose archived flag exists only in the search snapshot, as Search does not write it to live Onyx
            const report = {
                reportID: 'report1',
                policyID: 'policy1',
                type: CONST.REPORT.TYPE.EXPENSE,
                ownerAccountID: CURRENT_USER_ACCOUNT_ID,
                stateNum: CONST.REPORT.STATE_NUM.OPEN,
                statusNum: CONST.REPORT.STATUS_NUM.OPEN,
            };
            const transaction = createRandomTransaction(1);
            transaction.transactionID = 'tx1';
            transaction.reportID = report.reportID;
            mockSelectedTransactions = {tx1: makeSelectedTransaction({transaction, report})};
            mockCurrentSearchResults = {
                search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
                data: {
                    [`${ONYXKEYS.COLLECTION.REPORT}report1`]: report,
                    [`${ONYXKEYS.COLLECTION.POLICY}policy1`]: {id: 'policy1', type: CONST.POLICY.TYPE.TEAM, role: CONST.POLICY.ROLE.ADMIN},
                    [`${ONYXKEYS.COLLECTION.REPORT_NAME_VALUE_PAIRS}report1`]: {private_isArchived: '2026-01-01 00:00:00'},
                },
            };

            // When the bulk actions are created for the Expenses search
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

            // Then Move expenses stays hidden, because the bulk actions read the snapshot's archived flag
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
            });
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_REPORT)).toBe(false);
        });
    });
});

describe('useSearchBulkActions - a group checked through its header while its rows load', () => {
    const groupKey = `${CONST.SEARCH.GROUP_PREFIX}acme`;

    function buildUnreportedExpense(transactionID: string): Transaction {
        return {...createRandomTransaction(0), transactionID, reportID: CONST.REPORT.UNREPORTED_REPORT_ID};
    }

    function checkOnItsOwn(transactionID: string) {
        mockSelectedTransactions[transactionID] = makeSelectedTransaction({canHold: true, transaction: buildUnreportedExpense(transactionID), reportID: CONST.REPORT.UNREPORTED_REPORT_ID});
    }

    // Every write of a group's rows stamps them, and here the two rows checked through the header are the whole group.
    function markGroupWhole() {
        mockSelectedTransactions = {
            ...mockSelectedTransactions,
            tx1: {...mockSelectedTransactions.tx1, isEntireGroupSelected: true, coveredGroupCount: 2},
            tx2: {...mockSelectedTransactions.tx2, isEntireGroupSelected: true, coveredGroupCount: 2},
        };
    }

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = false;
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockEnabledBetas = [CONST.BETAS.BULK_EDIT];
        mockSelectedTransactions = {
            tx1: makeSelectedTransaction({canHold: true, groupKey, isSelectedViaGroup: true, transaction: buildUnreportedExpense('tx1'), reportID: CONST.REPORT.UNREPORTED_REPORT_ID}),
            tx2: makeSelectedTransaction({canHold: true, groupKey, isSelectedViaGroup: true, transaction: buildUnreportedExpense('tx2'), reportID: CONST.REPORT.UNREPORTED_REPORT_ID}),
        };
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        mockEnabledBetas = [];
        await Onyx.clear();
    });

    function renderWithGroupCount(count: number) {
        const loadedExpenses = Object.fromEntries(
            Object.values(mockSelectedTransactions).flatMap(({transaction}) => (transaction ? [[`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction]] : [])),
        );
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {...loadedExpenses, [groupKey]: {count, total: 12990, currency: CONST.CURRENCY.USD, merchant: 'Acme'}},
        };
        return renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});
    }

    async function getOfferedActions(count: number) {
        const {result} = renderWithGroupCount(count);
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });
        return result.current.headerButtonsOptions.map((option) => option.value);
    }

    it('offers only the actions that cover the whole group, as for a group checked while collapsed', async () => {
        // Given two loaded rows of a 692-expense group, both holdable, checked through its header

        // When the bulk actions are built
        const values = await getOfferedActions(692);

        // Then Hold is not offered, since it would hold two expenses under a selection that reads 692, while Export still is
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.HOLD);
        expect(values).toContain(CONST.SEARCH.BULK_ACTION_TYPES.EXPORT);
    });

    it('offers the Export options of the workspace its rows belong to', async () => {
        // Given two loaded rows of a 692-expense group on one workspace, each from a one-expense report, checked through its header
        mockSelectedTransactions = {
            tx1: {...mockSelectedTransactions.tx1, isFromOneTransactionReport: true},
            tx2: {...mockSelectedTransactions.tx2, isFromOneTransactionReport: true},
        };
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, {id: 'policy1', exportLayouts: {}});

        // When the bulk actions are built
        await getOfferedActions(692);

        // Then the templates are read for that workspace with report level export included, as they are for its rows
        const [, , , , policy, includeReportLevelExport] = mockGetExportTemplates.mock.lastCall ?? [];
        expect(policy?.id).toBe('policy1');
        expect(includeReportLevelExport).toBe(true);
    });

    it('offers the row actions for a wholly selected group whose rows a refresh kept off the page', async () => {
        // Given the group's two rows checked through its header and wholly selected, one of them kept off the page
        mockSelectedTransactions = {
            tx1: {...mockSelectedTransactions.tx1, isEntireGroupSelected: true},
            tx2: {...mockSelectedTransactions.tx2, isEntireGroupSelected: true, isKeptOffPage: true},
        };

        // When the bulk actions are built
        const values = await getOfferedActions(2);

        // Then Hold is still offered, since the kept row still names its expense
        expect(values).toContain(CONST.SEARCH.BULK_ACTION_TYPES.HOLD);
    });

    it('does not offer Edit multiple for expenses checked next to a group that is still loading', async () => {
        // Given two expenses checked on their own next to a 692-expense group checked through its header
        checkOnItsOwn('tx3');
        checkOnItsOwn('tx4');

        // When the bulk actions are built
        const values = await getOfferedActions(692);

        // Then Edit multiple is not offered, since it would edit the two expenses and none of the group's
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.EDIT);
    });

    it('offers the row actions and Edit multiple for the same selection once every row of the group is loaded', async () => {
        // Given the same two expenses next to the group, whose two checked rows are now the whole group
        checkOnItsOwn('tx3');
        checkOnItsOwn('tx4');
        markGroupWhole();

        // When the bulk actions are built
        const values = await getOfferedActions(2);

        // Then Hold and Edit multiple are offered, since both act on every checked expense
        expect(values).toContain(CONST.SEARCH.BULK_ACTION_TYPES.HOLD);
        expect(values).toContain(CONST.SEARCH.BULK_ACTION_TYPES.EDIT);
    });

    it('does not check whether the expenses can be edited together when the bulk edit beta is disabled', async () => {
        // Given the same fully loaded selection for a user without the bulk edit beta, who can never see Edit multiple
        checkOnItsOwn('tx3');
        checkOnItsOwn('tx4');
        markGroupWhole();
        mockEnabledBetas = [];
        const canEditMultipleTransactionsSpy = jest.spyOn(require('@libs/ReportUtils'), 'canEditMultipleTransactions');

        // When the bulk actions are built
        const values = await getOfferedActions(2);

        // Then the per expense edit checks are skipped, because their result could not change which actions are offered
        expect(canEditMultipleTransactionsSpy).not.toHaveBeenCalled();
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.EDIT);
        canEditMultipleTransactionsSpy.mockRestore();
    });

    it('does not offer Merge for an expense checked next to a group that is still loading', async () => {
        // Given one expense checked on its own next to a 692-expense group checked through its header
        checkOnItsOwn('tx3');

        // When the bulk actions are built
        const values = await getOfferedActions(692);

        // Then Merge is not offered, since it would merge the one expense as if nothing else were checked
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.MERGE);
    });

    it('offers Move under Select all next to a group that is still loading, since the move is sent as the query', async () => {
        // Given Select all, with two movable rows of one submitter loaded from a 692-expense group
        mockAreAllMatchingItemsSelected = true;
        mockSelectedTransactions = Object.fromEntries(Object.entries(mockSelectedTransactions).map(([key, entry]) => [key, {...entry, ownerAccountID: CURRENT_USER_ACCOUNT_ID}]));

        // When the bulk actions are built
        const values = await getOfferedActions(692);

        // Then Move is offered, since the query it sends reaches the rows not loaded
        expect(values).toContain(CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_REPORT);
    });

    it('keeps the selection it acts on the same across renders while a group is still loading, so nothing derived from it is rebuilt', async () => {
        // Given two loaded rows of a 692-expense group checked through its header
        const {result, rerender} = renderWithGroupCount(692);
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });
        const {selectedTransactionReportIDs} = result.current;

        // When the hook renders again with nothing changed
        rerender({});

        // Then what it derives from the selection is the same, since the group entry is not built again
        expect(result.current.selectedTransactionReportIDs).toBe(selectedTransactionReportIDs);
    });
});

describe('useSearchBulkActions - approval blockers', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];
        mockExcludedTransactions = {};
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        mockIsOffline = false;
        mockIsAccountLocked = false;
        mockIsDelegateAccessRestricted = false;
        mockAreAllMatchingItemsSelected = false;
        await Onyx.clear();
    });

    describe.each([false, true])('Select all: %s', (selectAll) => {
        it.each([
            {locked: true, offline: true, delegateRestricted: false, expected: 'hidden'},
            {locked: true, offline: true, delegateRestricted: true, expected: 'hidden'},
            {locked: false, offline: true, delegateRestricted: false, expected: 'hidden'},
            {locked: true, offline: false, delegateRestricted: false, expected: 'locked'},
            {locked: true, offline: false, delegateRestricted: true, expected: 'delegate'},
        ])('uses $expected behavior (locked=$locked, offline=$offline, delegateRestricted=$delegateRestricted)', async ({locked, offline, delegateRestricted, expected}) => {
            // Given an approvable selection and overlapping access/connectivity blockers.
            mockAreAllMatchingItemsSelected = selectAll;
            mockIsAccountLocked = locked;
            mockIsOffline = offline;
            mockIsDelegateAccessRestricted = delegateRestricted;
            const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});
            await waitFor(() => {
                expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
            });

            // When online, select Approve; offline, the action is not offered.
            const approveOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE);
            if (offline) {
                expect(approveOption).toBeUndefined();
            } else {
                expect(approveOption).toBeDefined();
                await act(async () => {
                    await approveOption?.onSelected?.();
                });
            }

            // Then access restrictions take precedence over connectivity without approving or clearing the selection.
            expect(mockShowDelegateNoAccessModal).toHaveBeenCalledTimes(expected === 'delegate' ? 1 : 0);
            expect(mockShowLockedAccountModal).toHaveBeenCalledTimes(expected === 'locked' ? 1 : 0);
            expect(mockShowDecisionModal).not.toHaveBeenCalled();
            expect(queueBulkApproveReports).not.toHaveBeenCalled();
            expect(approveMoneyRequest).not.toHaveBeenCalled();
            expect(mockClearSelectedTransactions).not.toHaveBeenCalled();
        });
    });
});

describe('useSearchBulkActions - Approve under Select all', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockShowConfirmModal.mockReset().mockResolvedValue({action: ModalActions.CLOSE});
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = true;
        await Onyx.clear();
        mockSelectedTransactions = {};
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it('queues a server-side bulk approval instead of approving per report', async () => {
        // Given "Select all" on a reports search with a loaded report the user can approve, so the selection can span more reports than are on the page
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(true);
        });

        // When the user selects Approve
        const approveOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE);
        await act(async () => {
            await approveOption?.onSelected?.();
        });

        // Then the approval is handed to the backend via the search query, not looped per loaded report
        expect(queueBulkApproveReports).toHaveBeenCalledTimes(1);
        expect(queueBulkApproveReports).toHaveBeenCalledWith(expect.any(String));
        expect(approveMoneyRequest).not.toHaveBeenCalled();
        expect(mockClearSelectedTransactions).toHaveBeenCalled();
    });

    it.each([
        {action: ModalActions.CLOSE, cleared: false},
        {action: ModalActions.CONFIRM, cleared: false},
        {action: ModalActions.CLOSE, cleared: true},
    ])('handles snapshot-only warnings before bulk approval ($action, live cleared: $cleared)', async ({action, cleared}) => {
        // Given an approvable report whose transaction and violation exist only in Search data
        const transaction = createMock<Transaction>({transactionID: 'tx1', reportID: 'report1', merchant: 'Merchant', amount: 100, currency: 'USD'});
        const violationKey = `${ONYXKEYS.COLLECTION.TRANSACTION_VIOLATIONS}tx1` as const;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];
        mockCurrentSearchResults = {
            data: {
                [`${ONYXKEYS.COLLECTION.TRANSACTION}tx1`]: transaction,
                [`${ONYXKEYS.COLLECTION.REPORT}report1`]: {reportID: 'report1', type: CONST.REPORT.TYPE.EXPENSE, policyID: 'policy1'},
                [violationKey]: [{name: CONST.VIOLATIONS.DUPLICATED_TRANSACTION, type: CONST.VIOLATION_TYPES.WARNING}],
            },
        };
        if (cleared) {
            await Onyx.set(violationKey, []);
        }
        mockShowConfirmModal.mockResolvedValue({action});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});
        await waitFor(() => expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(true));

        // When Select all approval is requested
        await act(async () => {
            await result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)?.onSelected?.();
        });

        // Then only confirmed or already-cleared warnings allow approval and selection cleanup
        expect(mockShowConfirmModal).toHaveBeenCalledTimes(cleared ? 0 : 1);
        const shouldApprove = cleared || action === ModalActions.CONFIRM;
        expect(queueBulkApproveReports).toHaveBeenCalledTimes(shouldApprove ? 1 : 0);
        expect(mockClearSelectedTransactions).toHaveBeenCalledTimes(shouldApprove ? 1 : 0);
    });

    it('leaves out reports the user deselected from the bulk approval', async () => {
        // Given "Select all" on a reports search, with report2 deselected afterwards
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];
        mockExcludedTransactions = {tx2: makeSelectedTransaction({reportID: 'report2'})};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(true);
        });

        // When the user selects Approve
        const approveOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE);
        await act(async () => {
            await approveOption?.onSelected?.();
        });

        // Then the query sent to the backend excludes report2, so it isn't approved
        expectQueryToExcludeReport(jest.mocked(queueBulkApproveReports).mock.calls.at(-1)?.at(0), 'report2');
    });

    it('queues the bulk approval when one of the selected reports can be approved', async () => {
        // Given "Select all" on a reports search, where only one loaded report can be approved
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true}), makeSelectedReport({reportID: 'report2'})];

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(true);
        });

        // When the user selects Approve
        const approveOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE);
        await act(async () => {
            await approveOption?.onSelected?.();
        });

        // Then the backend gets the search query and skips the report the user can't approve
        expect(queueBulkApproveReports).toHaveBeenCalledTimes(1);
    });

    it('keeps the Approve option when a loaded expense is held', async () => {
        // Given a held expense on the loaded page, which hides Approve for a normal selection
        mockSelectedTransactions = {tx1: makeSelectedTransaction({isHeld: true})};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];

        // When the bulk actions are built for a reports search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Approve is still offered, because the backend leaves held expenses out of the approval
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(true);
        });
    });

    it('hides the Approve option when no loaded report can be approved', async () => {
        // Given nothing on the loaded page can be approved by the user
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport()];

        // When the bulk actions are built for a reports search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Approve is not offered
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(false);
    });

    it('hides the Approve option on an expenses search', async () => {
        // Given "Select all" on an expenses search
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canApprove: true})];

        // When the bulk actions are built for an expenses search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Approve is not offered, because approve is a report action and expense rows only offer View
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.APPROVE)).toBe(false);
    });
});

describe('useSearchBulkActions - Submit under Select all', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = true;
        await Onyx.clear();
        mockSelectedTransactions = {};
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it('queues a server-side bulk submit instead of submitting per report', async () => {
        // Given "Select all" on a reports search with a loaded report the user can submit, so the selection can span more reports than are on the page
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true})];

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(true);
        });

        // When the user selects Submit
        const submitOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT);
        await act(async () => {
            await submitOption?.onSelected?.();
        });

        // Then the submit is handed to the backend via the search query, not looped per loaded report
        expect(queueBulkSubmitReports).toHaveBeenCalledTimes(1);
        expect(queueBulkSubmitReports).toHaveBeenCalledWith(expect.any(String));
        expect(submitMoneyRequestOnSearch).not.toHaveBeenCalled();
        expect(mockClearSelectedTransactions).toHaveBeenCalled();
    });

    it('leaves out reports the user deselected from the bulk submit', async () => {
        // Given "Select all" on a reports search, with report2 deselected afterwards
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true})];
        mockExcludedTransactions = {tx2: makeSelectedTransaction({reportID: 'report2'})};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(true);
        });

        // When the user selects Submit
        const submitOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT);
        await act(async () => {
            await submitOption?.onSelected?.();
        });

        // Then the query sent to the backend excludes report2, so it isn't submitted
        expectQueryToExcludeReport(jest.mocked(queueBulkSubmitReports).mock.calls.at(-1)?.at(0), 'report2');
    });

    it('queues the bulk submit when one of the selected reports can be submitted', async () => {
        // Given "Select all" on a reports search, where only one loaded report can be submitted
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true}), makeSelectedReport({reportID: 'report2'})];

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(true);
        });

        // When the user selects Submit
        const submitOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT);
        await act(async () => {
            await submitOption?.onSelected?.();
        });

        // Then the backend gets the search query and skips the report the user can't submit
        expect(queueBulkSubmitReports).toHaveBeenCalledTimes(1);
    });

    it('hides the Submit option when offline', async () => {
        // Given a submittable report is loaded but the user is offline
        mockIsOffline = true;
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true})];

        // When the bulk actions are built for a reports search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Submit is not offered
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(false);
    });

    it('hides the Submit option for a Submit plan workspace, where the approver is picked per report', async () => {
        // Given the loaded submittable report belongs to a Submit plan workspace
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, {id: 'policy1', type: CONST.POLICY.TYPE.SUBMIT});
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true})];

        // When the bulk actions are built for a reports search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Submit is not offered, because the backend cannot ask which approver to send each report to
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(false);
    });

    it('hides the Submit option when no loaded report can be submitted', async () => {
        // Given nothing on the loaded page can be submitted by the user
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport()];

        // When the bulk actions are built for a reports search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Submit is not offered
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(false);
    });

    it('hides the Submit option on an expenses search', async () => {
        // Given "Select all" on an expenses search
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockSelectedReports = [makeSelectedReport({canSubmit: true})];

        // When the bulk actions are built for an expenses search
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Submit is not offered, because submit is a report action and expense rows only offer View
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT)).toBe(false);
    });
});

describe('useSearchBulkActions - Change workspace', () => {
    const OTHER_SUBMITTER_EMAIL = 'other@example.com';

    async function addDraftReport(reportID: string, ownerAccountID: number) {
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${reportID}`, {
            reportID,
            policyID: 'policy1',
            type: CONST.REPORT.TYPE.EXPENSE,
            ownerAccountID,
            stateNum: CONST.REPORT.STATE_NUM.OPEN,
            statusNum: CONST.REPORT.STATUS_NUM.OPEN,
        });
    }

    function hasChangeWorkspaceOption(options: Array<{value: unknown}>) {
        return options.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_WORKSPACE);
    }

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = true;
        await Onyx.clear();
        mockSelectedTransactions = {tx1: makeSelectedTransaction({reportID: 'report1'})};
        mockExcludedTransactions = {};
        mockSelectedReports = [makeSelectedReport({reportID: 'report1'}), makeSelectedReport({reportID: 'report2'})];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
        await Onyx.merge(ONYXKEYS.PERSONAL_DETAILS_LIST, {
            [CURRENT_USER_ACCOUNT_ID]: {accountID: CURRENT_USER_ACCOUNT_ID, login: 'test@example.com'},
            [CURRENT_USER_ACCOUNT_ID + 1]: {accountID: CURRENT_USER_ACCOUNT_ID + 1, login: 'other@example.com'},
        });
        for (const policyID of ['policy1', 'policy2']) {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {id: policyID, name: policyID, type: CONST.POLICY.TYPE.TEAM, role: CONST.POLICY.ROLE.USER});
        }
        await addDraftReport('report1', CURRENT_USER_ACCOUNT_ID);
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID + 1);
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it('offers Change workspace under Select all when one loaded report can be moved', async () => {
        // Given "Select all" on a reports search with the user's own draft and someone else's draft loaded
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user picks Change workspace
        await waitFor(() => {
            expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(true);
        });
        const changeWorkspaceOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.CHANGE_WORKSPACE);
        await act(async () => {
            await changeWorkspaceOption?.onSelected?.();
        });

        // Then the workspace list opens, since the backend skips the reports the user can't move
        expect(Navigation.navigate).toHaveBeenCalledWith(ROUTES.SEARCH_CHANGE_WORKSPACE_RHP);
    });

    it('offers Change workspace for hand-picked reports the user can all move', async () => {
        // Given a hand-picked selection of two drafts the user owns
        mockAreAllMatchingItemsSelected = false;
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID);

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Change workspace is offered, the same as each report's own menu
        await waitFor(() => {
            expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(true);
        });
    });

    it('hides Change workspace for a hand-picked report that was exported', async () => {
        // Given a hand-picked draft of the user's that was exported, so its own menu has no Change workspace
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}report2`, {isExportedToIntegration: true});

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, the same as the exported report's own menu
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('hides Change workspace for a report whose export is only in its Onyx history', async () => {
        // Given an older draft with no export flag, whose export is in Onyx but not in the actions the search returned
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID);
        const exportAction = buildOptimisticExportIntegrationAction(CONST.POLICY.CONNECTIONS.NAME.QBO, true);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}report2`, {[exportAction.reportActionID]: exportAction});
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}report2`]: {
                    comment1: {reportActionID: 'comment1', actionName: CONST.REPORT.ACTIONS.TYPE.ADD_COMMENT, created: '2025-01-02 00:00:00.000'},
                },
            },
        };

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, the same as the report's own menu
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('hides Change workspace for a report with a commuter exclusion', async () => {
        // Given a hand-picked draft of the user's with a distance expense that had a commuter exclusion applied
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID);
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.TRANSACTION}tx9`]: {
                    transactionID: 'tx9',
                    reportID: 'report2',
                    iouRequestType: CONST.IOU.REQUEST_TYPE.DISTANCE_MAP,
                    comment: {customUnit: {commuterExclusion: 10}},
                },
            },
        };

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, the same as the report's own Change workspace page
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('hides Change workspace for a report exported after the search loaded', async () => {
        // Given a hand-picked draft the search results still show as not exported, while Onyx has it exported
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await addDraftReport('report2', CURRENT_USER_ACCOUNT_ID);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}report2`, {isExportedToIntegration: true});
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE_REPORT},
            data: {
                [`${ONYXKEYS.COLLECTION.REPORT}report2`]: {
                    reportID: 'report2',
                    policyID: 'policy1',
                    type: CONST.REPORT.TYPE.EXPENSE,
                    ownerAccountID: CURRENT_USER_ACCOUNT_ID,
                    stateNum: CONST.REPORT.STATE_NUM.OPEN,
                    statusNum: CONST.REPORT.STATUS_NUM.OPEN,
                    isExportedToIntegration: false,
                },
            },
        };

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, the same as the exported report's own menu
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('offers Change workspace for hand-picked reports when one of them can be moved', async () => {
        // Given a hand-picked selection of the user's draft and a draft they don't own
        mockAreAllMatchingItemsSelected = false;

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Change workspace is offered, the same as Select all, since the backend skips the draft the user can't move
        await waitFor(() => {
            expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(true);
        });
    });

    it('hides Change workspace when none of the hand-picked reports can be moved', async () => {
        // Given a hand-picked draft the user doesn't own
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, the same as the report's own menu
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('hides Change workspace when the submitter is not on any other workspace', async () => {
        // Given an admin hand-picks a draft whose submitter is only on the report's own workspace
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, {
            role: CONST.POLICY.ROLE.ADMIN,
            employeeList: {[OTHER_SUBMITTER_EMAIL]: {email: OTHER_SUBMITTER_EMAIL, role: CONST.POLICY.ROLE.USER}},
        });
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy2`, {role: CONST.POLICY.ROLE.ADMIN});

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered, since a bulk move can't invite the submitter to Workspace 2
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('offers Change workspace when the submitter is on another workspace the admin can move to', async () => {
        // Given an admin hand-picks a draft whose submitter is also on Workspace 2
        mockAreAllMatchingItemsSelected = false;
        mockSelectedReports = [makeSelectedReport({reportID: 'report2'})];
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, {
            role: CONST.POLICY.ROLE.ADMIN,
            employeeList: {[OTHER_SUBMITTER_EMAIL]: {email: OTHER_SUBMITTER_EMAIL, role: CONST.POLICY.ROLE.USER}},
        });
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy2`, {
            role: CONST.POLICY.ROLE.ADMIN,
            employeeList: {[OTHER_SUBMITTER_EMAIL]: {email: OTHER_SUBMITTER_EMAIL, role: CONST.POLICY.ROLE.USER}},
        });

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Change workspace is offered
        await waitFor(() => {
            expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(true);
        });
    });

    it('hides Change workspace offline', async () => {
        // Given the user is offline, so the backend can't move the reports now
        mockIsOffline = true;

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });

    it('does not offer Change workspace on an expenses search', async () => {
        // Given "Select all" on an expenses search, where the backend only moves reports
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Change workspace is not offered
        expect(hasChangeWorkspaceOption(result.current.headerButtonsOptions)).toBe(false);
    });
});

describe('useSearchBulkActions - Hold, Unhold and Reject under Select all', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = true;
        await Onyx.clear();
        mockSelectedTransactions = {};
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it('hides Hold, Unhold and Reject when a deselected group cannot be left out of the query', async () => {
        // Given "Select all" on a grouped expenses search, with a collapsed group deselected that has no filter to exclude it
        const excludedGroupKey = `${CONST.SEARCH.GROUP_PREFIX}123` as const;
        mockSelectedTransactions = {tx1: makeSelectedTransaction({canHold: true, canUnhold: true, canReject: true})};
        mockExcludedTransactions = {[excludedGroupKey]: makeSelectedTransaction()};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then none of them are offered, since the backend would act on the deselected group too
        const values = result.current.headerButtonsOptions.map((option) => option.value);
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.HOLD);
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD);
        expect(values).not.toContain(CONST.SEARCH.BULK_ACTION_TYPES.REJECT);
    });

    it('offers Hold when one loaded expense can be held, even if another cannot', async () => {
        // Given "Select all" with one holdable expense and one that is already held, which hides Hold for a normal selection
        mockSelectedTransactions = {tx1: makeSelectedTransaction({canHold: true}), tx2: makeSelectedTransaction({canHold: false, canUnhold: true})};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then both Hold and Unhold are offered, because the backend only acts on the expenses the user can act on
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.HOLD)).toBe(true);
        });
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBe(true);
    });

    it('sends an expense checked again inside a group deselected after Select all with the bulk unhold', async () => {
        // Given "Select all" on a merchant grouped search with the Airline group deselected, then one of its held expenses checked again
        const airlineGroupKey = `${CONST.SEARCH.GROUP_PREFIX}airline` as const;
        mockSelectedTransactions = {
            tx1: makeSelectedTransaction({canUnhold: true}),
            tx3: makeSelectedTransaction({canUnhold: true, groupKey: airlineGroupKey, reportAction: createMock<ReportAction>({childReportID: 'thread3'})}),
        };
        mockExcludedTransactions = {[airlineGroupKey]: makeSelectedTransaction()};
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {[airlineGroupKey]: {merchant: 'Airline', count: 2, total: 200, currency: 'USD'}},
        };

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBe(true);
        });

        // When the user selects Unhold
        const unholdOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD);
        await act(async () => {
            await unholdOption?.onSelected?.();
        });

        // Then the expense checked again goes to the backend with the search, since the search leaves its group out
        const [, , rowsCheckedInExcludedGroups] = jest.mocked(queueBulkExpenseAction).mock.calls.at(0) ?? [];
        expect(Object.keys(rowsCheckedInExcludedGroups ?? {})).toEqual(['tx3']);
        expect(mockUnholdRequest).not.toHaveBeenCalled();
    });

    it('queues a server-side bulk unhold without the expenses the user deselected', async () => {
        // Given "Select all" on an expenses search with a held expense loaded, and one expense deselected afterwards
        mockSelectedTransactions = {tx1: makeSelectedTransaction({canUnhold: true})};
        mockExcludedTransactions = {tx2: makeSelectedTransaction()};

        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBe(true);
        });

        // When the user selects Unhold
        const unholdOption = result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD);
        await act(async () => {
            await unholdOption?.onSelected?.();
        });

        // Then the search is handed to the backend with the deselected expense listed, so it stays held
        expect(queueBulkExpenseAction).toHaveBeenCalledTimes(1);
        const [action, allMatchingQuery] = jest.mocked(queueBulkExpenseAction).mock.calls.at(0) ?? [];
        expect(action).toBe(CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD);
        expect(allMatchingQuery?.excludedTransactionIDList).toEqual(['tx2']);
        expect(mockClearSelectedTransactions).toHaveBeenCalled();
    });

    it('does not offer the backend bulk actions on an invoice search', async () => {
        // Given "Select all" on an invoice search with an expense that could be held, unheld, rejected or approved
        mockSelectedTransactions = {
            tx1: makeSelectedTransaction({canHold: true, canUnhold: true, canReject: true, action: CONST.SEARCH.ACTION_TYPES.APPROVE}),
        };

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: {...baseQueryJSON, type: CONST.SEARCH.DATA_TYPES.INVOICE}}), {wrapper: OnyxListItemProvider});

        // Then none of them is offered, because the backend only runs them on expense and report searches
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.EXPORT)).toBe(true);
        });
        const offeredValues = result.current.headerButtonsOptions.map((option) => option.value);
        for (const value of [
            CONST.SEARCH.BULK_ACTION_TYPES.HOLD,
            CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD,
            CONST.SEARCH.BULK_ACTION_TYPES.REJECT,
            CONST.SEARCH.BULK_ACTION_TYPES.APPROVE,
            CONST.SEARCH.BULK_ACTION_TYPES.SUBMIT,
            CONST.SEARCH.BULK_ACTION_TYPES.DELETE,
        ]) {
            expect(offeredValues).not.toContain(value);
        }
    });

    it('offers Reject on an expenses search when one loaded expense can be rejected', async () => {
        // Given "Select all" on an expenses search with one rejectable expense and one that is not, which hides Reject for a normal selection
        mockSelectedTransactions = {tx1: makeSelectedTransaction({canReject: true}), tx2: makeSelectedTransaction({canReject: false})};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Reject is offered, because the backend only rejects expenses on reports the user can reject
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.REJECT)).toBe(true);
        });
    });

    it('does not offer Reject on a reports search', async () => {
        // Given "Select all" on a reports search with a rejectable expense loaded
        mockSelectedTransactions = {tx1: makeSelectedTransaction({canReject: true})};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Reject is not offered, the same as for a normal selection of reports
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.REJECT)).toBe(false);
    });

    it('hides Hold and Unhold when no loaded expense can be held or unheld', async () => {
        // Given nothing on the loaded page can be held or unheld
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then neither is offered
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.HOLD)).toBe(false);
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.UNHOLD)).toBe(false);
    });
});

async function pressDelete(result: {current: ReturnType<typeof useSearchBulkActions>}) {
    await waitFor(() => {
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(true);
    });
    await act(async () => {
        await result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)?.onSelected?.();
    });
}

describe('useSearchBulkActions - Delete under Select all', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockIsNetworkOffline = false;
        mockCanDeleteAnyLoadedItem = true;
        mockAreAllMatchingItemsSelected = true;
        await Onyx.clear();
        mockSelectedTransactions = {tx1: makeSelectedTransaction()};
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockCurrentSearchResults = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});

        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    it('queues a server-side delete of every matching report once the user confirms', async () => {
        // Given "Select all" on a reports search and a user who confirms the delete
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CONFIRM});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user deletes the selection
        await pressDelete(result);

        // Then the search is handed to the backend to delete the reports, not looped per loaded report
        expect(queueBulkDeleteReports).toHaveBeenCalledWith(expect.any(String));
        expect(queueBulkDeleteExpenses).not.toHaveBeenCalled();
        expect(mockClearSelectedTransactions).toHaveBeenCalled();
    });

    it('queues a server-side delete of every matching expense without the ones the user deselected', async () => {
        // Given "Select all" on an expenses search with one expense deselected, and a user who confirms the delete
        mockExcludedTransactions = {tx2: makeSelectedTransaction()};
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CONFIRM});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user deletes the selection
        await pressDelete(result);

        // Then the search is handed to the backend with the deselected expense listed, so it is kept
        expect(queueBulkDeleteExpenses).toHaveBeenCalledWith(expect.any(String), ['tx2']);
        expect(queueBulkDeleteReports).not.toHaveBeenCalled();
    });

    it('deletes nothing when the user goes offline while the confirmation is open', async () => {
        // Given "Select all" while online, and a user who loses connection before confirming the delete
        mockShowConfirmModal.mockImplementation(() => {
            mockIsNetworkOffline = true;
            return Promise.resolve({action: ModalActions.CONFIRM});
        });
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user confirms
        await pressDelete(result);

        // Then nothing is queued, since the backend would delete whatever matches once the device reconnects
        expect(queueBulkDeleteExpenses).not.toHaveBeenCalled();
        expect(queueBulkDeleteReports).not.toHaveBeenCalled();
        expect(mockShowDecisionModal).toHaveBeenCalled();
    });

    it('hides Delete when a deselected group cannot be left out of the query', async () => {
        // Given "Select all" on a grouped expenses search, with a collapsed group deselected that has no filter to exclude it
        mockExcludedTransactions = {[`${CONST.SEARCH.GROUP_PREFIX}123`]: makeSelectedTransaction()};

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Delete isn't offered, since the backend would delete the deselected group too
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(false);
    });

    it('hides Delete when an expense is checked again inside a group deselected after Select all', async () => {
        // Given "Select all" on a merchant grouped search with the Airline group deselected, then one of its expenses checked again
        const airlineGroupKey = `${CONST.SEARCH.GROUP_PREFIX}airline` as const;
        mockSelectedTransactions = {tx1: makeSelectedTransaction(), tx3: makeSelectedTransaction({groupKey: airlineGroupKey})};
        mockExcludedTransactions = {[airlineGroupKey]: makeSelectedTransaction()};
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {[airlineGroupKey]: {merchant: 'Airline', count: 2, total: 200, currency: 'USD'}},
        };

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: groupedExpenseQueryJSON}), {wrapper: OnyxListItemProvider});

        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Delete isn't offered, since the backend would skip the expense checked again with the rest of its group
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(false);
    });

    it('offers Delete when a loaded item can be deleted', async () => {
        // Given "Select all" on an expenses search with a loaded expense the user can delete
        mockCanDeleteAnyLoadedItem = true;

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // Then Delete is offered, since the backend skips the matches the user can't delete
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(true);
        });
    });

    it('hides Delete when no loaded item can be deleted', async () => {
        // Given "Select all" on an expenses search where none of the loaded expenses can be deleted
        mockCanDeleteAnyLoadedItem = false;

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Delete isn't offered
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(false);
    });

    it('confirms the whole selection when one loaded expense is left checked', async () => {
        // Given "Select all" on an expenses search with one loaded expense left checked
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CLOSE});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user chooses Delete
        await pressDelete(result);

        // Then the confirmation is about every selected expense, since the ones that aren't loaded are deleted too
        expect(mockTranslate).toHaveBeenCalledWith('iou.deleteExpense', {count: CONST.SEARCH.RESULTS_PAGE_SIZE});
        expect(mockTranslate).toHaveBeenCalledWith('iou.deleteAllSelectedExpensesConfirmation');
    });

    it('warns about pending expenses when one is loaded', async () => {
        // Given "Select all" on an expenses search with a pending expense left checked
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {[`${ONYXKEYS.COLLECTION.TRANSACTION}tx1`]: {transactionID: 'tx1', status: CONST.TRANSACTION.STATUS.PENDING}},
        };
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CLOSE});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user chooses Delete
        await pressDelete(result);

        // Then the confirmation says it may be imported again
        expect(mockTranslate).toHaveBeenCalledWith('iou.deleteAllSelectedExpensesSomePendingConfirmation');
    });

    it('confirms the whole selection of reports', async () => {
        // Given "Select all" on a reports search with one loaded report left checked
        mockSelectedReports = [makeSelectedReport()];
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CLOSE});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user chooses Delete
        await pressDelete(result);

        // Then the confirmation is about every selected report
        expect(mockTranslate).toHaveBeenCalledWith('iou.deleteReport', {count: CONST.SEARCH.RESULTS_PAGE_SIZE});
        expect(mockTranslate).toHaveBeenCalledWith('iou.deleteAllSelectedReportsConfirmation');
    });

    it('hides Delete when the search has a limit', async () => {
        // Given "Select all" on an expenses search limited to 60 results, with a loaded expense the user can delete
        mockCanDeleteAnyLoadedItem = true;

        // When the bulk actions are built
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: {...baseQueryJSON, limit: 60}}), {wrapper: OnyxListItemProvider});
        await waitFor(() => {
            expect(result.current.headerButtonsOptions.length).toBeGreaterThan(0);
        });

        // Then Delete isn't offered, since the backend would delete the matches past the limit too
        expect(result.current.headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE)).toBe(false);
    });

    it('leaves out a report the user deselected from the bulk delete', async () => {
        // Given "Select all" on a reports search, with report2 deselected afterwards, and a user who confirms the delete
        mockSelectedReports = [makeSelectedReport()];
        mockExcludedTransactions = {tx2: makeSelectedTransaction({reportID: 'report2'})};
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CONFIRM});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: expenseReportQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user deletes the selection
        await pressDelete(result);

        // Then the query sent to the backend excludes report2, so it isn't deleted
        expectQueryToExcludeReport(jest.mocked(queueBulkDeleteReports).mock.calls.at(-1)?.at(0), 'report2');
    });

    it('deletes nothing when the user cancels the confirmation', async () => {
        // Given "Select all" and a user who cancels the delete confirmation
        mockShowConfirmModal.mockResolvedValue({action: ModalActions.CLOSE});
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});

        // When the user backs out
        await pressDelete(result);

        // Then nothing is queued
        expect(queueBulkDeleteExpenses).not.toHaveBeenCalled();
        expect(queueBulkDeleteReports).not.toHaveBeenCalled();
    });
});

describe('useSearchBulkActions - an expense that is already split', () => {
    const REPORT_ID = 'report1';
    const ORIGINAL_ID = 'original';
    const workspaceReport = {
        reportID: REPORT_ID,
        policyID: 'policy1',
        type: CONST.REPORT.TYPE.EXPENSE,
        ownerAccountID: CURRENT_USER_ACCOUNT_ID,
        stateNum: CONST.REPORT.STATE_NUM.OPEN,
        statusNum: CONST.REPORT.STATUS_NUM.OPEN,
    };
    type Kind = 'manual' | 'per diem' | 'distance' | 'card';

    function buildExpense(transactionID: string, amount: number, kind: Kind, overrides: Partial<Transaction> = {}): Transaction {
        const isPerDiem = kind === 'per diem';
        return {
            ...createRandomTransaction(1),
            transactionID,
            reportID: REPORT_ID,
            amount,
            modifiedAmount: '',
            currency: CONST.CURRENCY.USD,
            managedCard: kind === 'card',
            status: CONST.TRANSACTION.STATUS.POSTED,
            ...(isPerDiem && {iouRequestType: CONST.IOU.REQUEST_TYPE.PER_DIEM}),
            ...(kind === 'distance' && {iouRequestType: CONST.IOU.REQUEST_TYPE.DISTANCE}),
            comment: {
                originalTransactionID: ORIGINAL_ID,
                source: CONST.IOU.TYPE.SPLIT,
                ...(isPerDiem && {customUnit: {name: CONST.CUSTOM_UNITS.NAME_PER_DIEM_INTERNATIONAL}}),
            },
            ...overrides,
        };
    }

    function buildSplit(kind: Kind, count = 3, originalAmount = count * -100) {
        const original = buildExpense(ORIGINAL_ID, originalAmount, kind, {reportID: CONST.REPORT.SPLIT_REPORT_ID});
        original.comment = {...original.comment, originalTransactionID: undefined, source: undefined};
        const children = Array.from({length: count}, (_, index) => buildExpense(`child${index + 1}`, -100, kind));
        return {original, children};
    }

    const toCollection = (transactions: Transaction[]) =>
        Object.fromEntries(transactions.map((transaction) => [`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction]));

    function select(transaction: Transaction, overrides: Partial<SelectedTransactions[string]> = {}) {
        return makeSelectedTransaction({
            canSplit: true,
            hasBeenSplit: true,
            transaction,
            report: workspaceReport,
            reportID: transaction.reportID,
            reportAction: createMock<ReportAction>({
                reportActionID: `action-${transaction.transactionID}`,
                actionName: CONST.REPORT.ACTIONS.TYPE.IOU,
                actorAccountID: CURRENT_USER_ACCOUNT_ID,
                originalMessage: {type: CONST.IOU.REPORT_ACTION_TYPE.CREATE, IOUTransactionID: transaction.transactionID},
            }),
            ...overrides,
        });
    }

    // Search never returns the original of a split, only its splits (checked against real Search responses)
    const withoutOriginal = (transactions: Transaction[]) => transactions.filter((transaction) => transaction.reportID !== CONST.REPORT.SPLIT_REPORT_ID);

    async function load(onyxTransactions: Transaction[], searchTransactions: Transaction[] = withoutOriginal(onyxTransactions)) {
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${REPORT_ID}`, workspaceReport);
        for (const transaction of onyxTransactions) {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction);
        }
        mockCurrentSearchResults = {
            search: {type: CONST.SEARCH.DATA_TYPES.EXPENSE},
            data: {...toCollection(searchTransactions), [`${ONYXKEYS.COLLECTION.REPORT}${REPORT_ID}`]: workspaceReport},
        };
        await waitForBatchedUpdates();
    }

    async function getBulkActions() {
        const {result} = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});
        await waitForBatchedUpdates();
        const {headerButtonsOptions} = result.current;
        return {
            splitOption: headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SPLIT),
            hasDelete: headerButtonsOptions.some((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.DELETE),
        };
    }

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        mockIsOffline = false;
        mockAreAllMatchingItemsSelected = false;
        mockExcludedTransactions = {};
        mockSelectedReports = [];
        mockSelfDMReport = undefined;
        mockGetExportTemplates.mockReturnValue({customTemplates: [], defaultTemplates: []});
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: CURRENT_USER_ACCOUNT_ID, email: 'test@example.com'});
    });

    afterEach(async () => {
        mockSelfDMReport = undefined;
        await Onyx.clear();
    });

    it.each<[Kind, boolean, boolean]>([
        ['per diem', false, true],
        ['manual', true, false],
        ['distance', true, false],
        ['card', false, false],
    ])('offers Edit splits for one %s split among several (Delete offered: %s)', async (kind, isDeleteOffered, opensSplitPage) => {
        // Given one of three splits selected on Spend
        const {original, children} = buildSplit(kind);
        await load([original, ...children]);
        mockSelectedTransactions = {child1: select(children[0])};

        // When the bulk actions are built and the split entry is picked
        const {splitOption, hasDelete} = await getBulkActions();
        act(() => {
            splitOption?.onSelected?.();
        });

        // Then it edits the existing splits, and a per diem split opens on its own page without a Delete, as in the expense view
        expect(splitOption?.text).toBe('iou.editSplits');
        expect(hasDelete).toBe(isDeleteOffered);
        expect(jest.mocked(initSplitExpense).mock.lastCall?.[8]?.navigateToEditSplitExpense).toBe(opensSplitPage);
    });

    // What opening the expense report puts in Onyx: the original and every split the report holds
    async function respondToOpenReport(transactions: Transaction[]) {
        await act(async () => {
            for (const transaction of transactions) {
                await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION}${transaction.transactionID}`, transaction);
            }
            await Onyx.merge(`${ONYXKEYS.COLLECTION.RAM_ONLY_REPORT_LOADING_STATE}${REPORT_ID}`, {isLoadingInitialReportActions: false, hasOnceLoadedReportActions: true});
            await waitForBatchedUpdates();
        });
    }

    async function renderBulkActions() {
        const view = renderHook(() => useSearchBulkActions({queryJSON: baseQueryJSON}), {wrapper: OnyxListItemProvider});
        await waitForBatchedUpdates();
        const getSplitOption = () => view.result.current.headerButtonsOptions.find((option) => option.value === CONST.SEARCH.BULK_ACTION_TYPES.SPLIT);
        const update = async () => {
            view.rerender({});
            await act(waitForBatchedUpdates);
        };
        return {getSplitOption, update};
    }

    it.each<[Kind, string, (children: Transaction[]) => Transaction[], (children: Transaction[]) => Transaction[]]>([
        ['per diem', 'every split listed', (children) => children, (children) => children],
        ['manual', 'every split listed', (children) => children, (children) => children],
        ['per diem', 'a search filtered to one split', (children) => [children[0]], (children) => [children[0]]],
        ['manual', 'a search filtered to one split', () => [], (children) => [children[0]]],
    ])('loads the expense report and then offers Edit splits for a %s split with %s on a cold cache', async (kind, _label, getCached, getFound) => {
        // Given a cleared cache, where neither Onyx nor the search results hold the original
        const {original, children} = buildSplit(kind);
        await load(getCached(children), getFound(children));
        mockSelectedTransactions = {child1: select(children[0])};

        // When one split is selected
        const {getSplitOption, update} = await renderBulkActions();
        await update();

        // Then the expense report is requested once, without reading it or starting guided setup, and nothing is offered yet
        expect(openReport).toHaveBeenCalledTimes(1);
        expect(openReport).toHaveBeenCalledWith(expect.objectContaining({reportID: REPORT_ID, shouldMarkAsRead: false, shouldKeepManualUnreadMarker: true, introSelected: undefined}));
        expect(getSplitOption()).toBeUndefined();

        // When the report arrives
        await respondToOpenReport([original, ...children]);

        // Then Edit splits appears and is handed every split, so saving it cannot delete any
        expect(getSplitOption()?.text).toBe('iou.editSplits');
        act(() => {
            getSplitOption()?.onSelected?.();
        });
        expect(Object.keys(jest.mocked(initSplitExpense).mock.lastCall?.[8]?.searchTransactions ?? {})).toEqual(expect.arrayContaining(Object.keys(toCollection([original, ...children]))));
        expect(openReport).toHaveBeenCalledTimes(1);
    });

    it('keeps Edit splits hidden, without asking again, when the report does not bring every split', async () => {
        // Given a split whose sibling is neither in the report nor in the search results
        const {original, children} = buildSplit('manual');
        await load([], [children[0]]);
        mockSelectedTransactions = {child1: select(children[0])};
        const {getSplitOption, update} = await renderBulkActions();

        // When the report arrives without that sibling and the same split is selected again
        await respondToOpenReport([original, children[0], children[1]]);
        mockSelectedTransactions = {};
        await update();
        mockSelectedTransactions = {child1: select(children[0])};
        await update();

        // Then editing stays closed, since saving could delete it, and the loaded report is not requested again
        expect(getSplitOption()).toBeUndefined();
        expect(openReport).toHaveBeenCalledTimes(1);
    });

    it('retries a failed load only when the split is selected again', async () => {
        // Given a request that fails, which leaves the report not loaded
        const {children} = buildSplit('manual');
        await load(children);
        mockSelectedTransactions = {child1: select(children[0])};
        const {getSplitOption, update} = await renderBulkActions();
        for (const isLoadingInitialReportActions of [true, false]) {
            await act(async () => {
                await Onyx.merge(`${ONYXKEYS.COLLECTION.RAM_ONLY_REPORT_LOADING_STATE}${REPORT_ID}`, {isLoadingInitialReportActions});
                await waitForBatchedUpdates();
            });
        }
        await update();

        // Then nothing retries on its own
        expect(openReport).toHaveBeenCalledTimes(1);
        expect(getSplitOption()).toBeUndefined();

        // When the split is selected again
        mockSelectedTransactions = {};
        await update();
        mockSelectedTransactions = {child1: select(children[0])};
        await update();

        // Then it is requested once more
        expect(openReport).toHaveBeenCalledTimes(2);
    });

    it('waits for the connection before loading the report', async () => {
        // Given a cleared cache while offline, where a write would only be queued
        const {children} = buildSplit('manual');
        await load(children);
        mockIsOffline = true;
        mockSelectedTransactions = {child1: select(children[0])};
        const {update} = await renderBulkActions();
        expect(openReport).not.toHaveBeenCalled();

        // When the connection returns
        mockIsOffline = false;
        await update();

        // Then the report is requested
        expect(openReport).toHaveBeenCalledTimes(1);
    });

    it.each<[string, (split: ReturnType<typeof buildSplit>) => {onyx: Transaction[]; selection: SelectedTransactions}]>([
        ['every split and the original are loaded', ({original, children}) => ({onyx: [original, ...children], selection: {child1: select(children[0])}})],
        ['several splits are selected', ({children}) => ({onyx: children, selection: {child1: select(children[0]), child2: select(children[1])}})],
        ['the split cannot be edited', ({children}) => ({onyx: children, selection: {child1: select(children[0], {canSplit: false})}})],
        ['the expense is not split', ({children}) => ({onyx: children, selection: {child1: select(children[0], {hasBeenSplit: false})}})],
        [
            'the split is unreported',
            ({children}) => {
                const unreported = {...children[0], reportID: CONST.REPORT.UNREPORTED_REPORT_ID};
                return {onyx: [unreported], selection: {child1: select(unreported)}};
            },
        ],
    ])('requests no report when %s', async (_label, getCase) => {
        // Given a selection that either needs nothing or could not use what a report returns
        const {onyx, selection} = getCase(buildSplit('manual'));
        await load(onyx);
        mockSelectedTransactions = selection;

        // When the bulk actions are built
        await renderBulkActions();

        // Then no request is made
        expect(openReport).not.toHaveBeenCalled();
    });

    it.each<Kind>(['per diem', 'manual'])('offers Split and Delete for the only %s split left', async (kind) => {
        // Given a split whose single child accounts for the whole original expense
        const {original, children} = buildSplit(kind, 1);
        await load([original, ...children]);
        mockSelectedTransactions = {child1: select(children[0])};

        // When the bulk actions are built
        const {splitOption, hasDelete} = await getBulkActions();

        // Then it can be split again or deleted, as in the report and expense views
        expect(splitOption?.text).toBe('iou.split');
        expect(hasDelete).toBe(true);
    });

    it.each<[string, Kind, (split: ReturnType<typeof buildSplit>) => Transaction[]]>([
        ['a per diem sibling is not loaded', 'per diem', ({original, children}) => [original, children[0], children[1]]],
        ['a manual sibling is not loaded', 'manual', ({original, children}) => [original, children[0], children[1]]],
        ['no per diem sibling is loaded', 'per diem', ({original, children}) => [original, children[0]]],
        ['no manual sibling is loaded', 'manual', ({original, children}) => [original, children[0]]],
        ['the per diem original is not loaded', 'per diem', ({children}) => children],
        ['the manual original is not loaded', 'manual', ({children}) => children],
        ['the split was reverted and stale splits are still listed', 'manual', ({original, children}) => [{...original, reportID: REPORT_ID}, ...children]],
        [
            'a manual sibling is pending deletion',
            'manual',
            ({original, children}) => [original, children[0], children[1], {...children[2], pendingAction: CONST.RED_BRICK_ROAD_PENDING_ACTION.DELETE}],
        ],
    ])('offers neither Edit splits nor Split when %s', async (_label, kind, getLoaded) => {
        // Given splits that do not add up to the original, as a filtered search or a cleared cache can leave them
        const split = buildSplit(kind);
        await load(getLoaded(split));
        mockSelectedTransactions = {child1: select(split.children[0])};

        // When the bulk actions are built
        const {splitOption, hasDelete} = await getBulkActions();

        // Then the split flow stays closed, since saving it could delete the missing splits, and per diem keeps no Delete
        expect(splitOption).toBeUndefined();
        expect(hasDelete).toBe(kind !== 'per diem');
    });

    it('offers no split entry when the report the split pages need is not in Onyx', async () => {
        // Given a complete split whose report only the search results hold
        const {original, children} = buildSplit('manual');
        await load([original, ...children]);
        await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${REPORT_ID}`, null);
        mockSelectedTransactions = {child1: select(children[0])};

        // When the bulk actions are built
        const {splitOption} = await getBulkActions();

        // Then Edit splits is not offered, since the split page would show Not Found
        expect(splitOption).toBeUndefined();
    });

    it('offers no split entry when several splits of the expense are selected', async () => {
        // Given every split of an expense selected
        const {original, children} = buildSplit('per diem');
        await load([original, ...children]);
        mockSelectedTransactions = Object.fromEntries(children.map((child) => [child.transactionID, select(child)]));

        // When the bulk actions are built
        const {splitOption} = await getBulkActions();

        // Then there is no split entry, since it works on one expense
        expect(splitOption).toBeUndefined();
    });

    it.each([
        ['the owner of an open report', {}, {}, CURRENT_USER_ACCOUNT_ID, CONST.POLICY.ROLE.USER, true],
        ['an admin on a submitted report of another member', {stateNum: 1, statusNum: 1}, {ownerAccountID: 2}, 2, CONST.POLICY.ROLE.ADMIN, true],
        ['the owner of an approved report', {stateNum: 2, statusNum: 3}, {}, CURRENT_USER_ACCOUNT_ID, CONST.POLICY.ROLE.USER, false],
        ['an admin on a paid report', {stateNum: 2, statusNum: 4}, {}, CURRENT_USER_ACCOUNT_ID, CONST.POLICY.ROLE.ADMIN, false],
        ['another member without a role on the report', {}, {ownerAccountID: 2}, 2, CONST.POLICY.ROLE.USER, false],
    ])('follows the expense view permission for %s', async (_label, state, owner, actorAccountID, role, isOffered) => {
        // Given a per diem split selected through the same builder Spend uses, so eligibility is not stubbed
        const {original, children} = buildSplit('per diem');
        const report = {...workspaceReport, ...state, ...owner};
        const policy = {id: 'policy1', type: CONST.POLICY.TYPE.TEAM, role, employeeList: {'test@example.com': {email: 'test@example.com', role}}};
        await load([original, ...children]);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${REPORT_ID}`, report);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}policy1`, policy);
        await waitForBatchedUpdates();
        const item = createMock<TransactionListItemType>({...children[0], keyForList: 'child1', report, policy, reportAction: select(children[0]).reportAction});
        item.reportAction = createMock<ReportAction>({...item.reportAction, actorAccountID});
        const [key, entry] = mapTransactionItemToSelectedEntry({
            item,
            itemTransaction: children[0],
            originalItemTransaction: original,
            currentUserLogin: 'test@example.com',
            currentUserAccountID: CURRENT_USER_ACCOUNT_ID,
            selfDMReport: undefined,
            allowNegativeAmount: false,
            parentReport: undefined,
            rules: undefined,
        });
        mockSelectedTransactions = {[key]: entry};

        // When the bulk actions are built
        const {splitOption} = await getBulkActions();

        // Then Edit splits follows the permission to split that expense
        expect(splitOption?.text).toBe(isOffered ? 'iou.editSplits' : undefined);
    });

    it('offers Edit splits for a per diem split in the self DM', async () => {
        // Given an unreported per diem split, whose report is the self DM
        const selfDMReport = {reportID: 'selfDM', type: CONST.REPORT.TYPE.CHAT, chatType: CONST.REPORT.CHAT_TYPE.SELF_DM};
        const {original, children} = buildSplit('per diem');
        const unreported = children.map((child) => ({...child, reportID: CONST.REPORT.UNREPORTED_REPORT_ID}));
        await load([original, ...unreported]);
        mockSelfDMReport = selfDMReport;
        mockSelectedTransactions = {child1: select(unreported[0], {report: undefined})};

        // When the bulk actions are built
        const {splitOption} = await getBulkActions();

        // Then Edit splits is offered
        expect(splitOption?.text).toBe('iou.editSplits');
    });

    it('keeps Split for an expense that is not split', async () => {
        // Given an ordinary expense
        const expense = buildExpense('child1', -100, 'manual', {comment: {}});
        await load([expense]);
        mockSelectedTransactions = {child1: select(expense, {hasBeenSplit: false})};

        // When the bulk actions are built
        const {splitOption, hasDelete} = await getBulkActions();

        // Then the menu is as before
        expect(splitOption?.text).toBe('iou.split');
        expect(hasDelete).toBe(true);
    });
});

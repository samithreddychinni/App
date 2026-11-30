import Navigation from '@libs/Navigation/Navigation';
import {navigateToLinkedReportAction} from '@libs/ReportUtils';

import CONST from '@src/CONST';
import NAVIGATORS from '@src/NAVIGATORS';
import ONYXKEYS from '@src/ONYXKEYS';
import ROUTES from '@src/ROUTES';
import SCREENS from '@src/SCREENS';
import type {Report, ReportAction} from '@src/types/onyx';

import Onyx from 'react-native-onyx';

import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

jest.mock('@expensify/react-native-hybrid-app', () => ({
    __esModule: true,
    default: {
        isHybridApp: jest.fn(() => false),
    },
}));

jest.mock('@libs/Log', () => ({
    __esModule: true,
    default: {
        warn: jest.fn(),
        info: jest.fn(),
        alert: jest.fn(),
        hmmm: jest.fn(),
        clientLoggingCallback: jest.fn(),
        serverLoggingCallback: jest.fn(),
    },
}));

const mockGetRootState = jest.fn();

jest.mock('@libs/Navigation/Navigation', () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    setParams: jest.fn(),
    setNavigationActionToMicrotaskQueue: jest.fn((cb: () => void) => cb()),
    navigationRef: {
        current: {
            getRootState: () => mockGetRootState() as unknown,
        },
        getRootState: () => mockGetRootState() as unknown,
    },
}));

describe('navigateToLinkedReportAction', () => {
    const mockNavigate = jest.mocked(Navigation.navigate);
    const mockGoBack = jest.mocked(Navigation.goBack);
    const mockSetParams = jest.mocked(Navigation.setParams);

    const EXPENSE_REPORT_ID = '1234567890';
    const PARENT_IOU_ACTION_ID = 'iou_action_123';
    const TRANSACTION_THREAD_ID = '9876543210';
    const COMMENT_THREAD_ID = '5555555555';
    const ACTION_ID = 'action_111';

    const expenseReport: Report = {
        reportID: EXPENSE_REPORT_ID,
        type: CONST.REPORT.TYPE.EXPENSE,
        chatReportID: 'chat_expense_report',
        transactionCount: 1,
    };

    const transactionThread: Report = {
        reportID: TRANSACTION_THREAD_ID,
        parentReportID: EXPENSE_REPORT_ID,
        parentReportActionID: PARENT_IOU_ACTION_ID,
        type: CONST.REPORT.TYPE.CHAT,
    };

    const normalChat: Report = {
        reportID: 'chat_123',
        type: CONST.REPORT.TYPE.CHAT,
    };

    const parentCommentAction: ReportAction = {
        reportActionID: ACTION_ID,
        actionName: CONST.REPORT.ACTIONS.TYPE.ADD_COMMENT,
        created: '2026-11-24 10:00:00',
        message: [{type: 'COMMENT', html: 'Test comment', text: 'Test comment'}],
    };

    const iouAction: ReportAction<typeof CONST.REPORT.ACTIONS.TYPE.IOU> = {
        reportActionID: PARENT_IOU_ACTION_ID,
        actionName: CONST.REPORT.ACTIONS.TYPE.IOU,
        childReportID: TRANSACTION_THREAD_ID,
        message: [{type: 'COMMENT', html: 'USD 1.00', text: 'USD 1.00'}],
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- the fixture needs the IOU data that getOriginalMessage reads to find the one-transaction thread
        originalMessage: {
            IOUTransactionID: 'transaction_123',
            IOUReportID: EXPENSE_REPORT_ID,
            type: CONST.IOU.REPORT_ACTION_TYPE.CREATE,
            amount: 100,
            currency: CONST.CURRENCY.USD,
        },
    };

    beforeAll(async () => {
        Onyx.init({keys: ONYXKEYS});
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${EXPENSE_REPORT_ID}`, expenseReport);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${TRANSACTION_THREAD_ID}`, transactionThread);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${EXPENSE_REPORT_ID}`, {
            [PARENT_IOU_ACTION_ID]: iouAction,
        });
        await waitForBatchedUpdates();
    });

    afterAll(() => Onyx.clear());

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('should pop thread and setParams on route below when route below is an expense report and ancestor is its one-transaction thread', () => {
        // Given the RHP shows a one-expense report with the comment thread on top, and the parent comment belongs to its transaction thread
        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'expense-report-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: EXPENSE_REPORT_ID},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: transactionThread,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then the screen below is reused, pointed at the transaction thread so the comment is found and highlighted, and the thread is popped

        expect(mockSetParams).toHaveBeenCalledWith({reportID: TRANSACTION_THREAD_ID, reportActionID: ACTION_ID}, 'expense-report-route-key', 'rhp-state-key');
        expect(mockGoBack).toHaveBeenCalledTimes(1);
        expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('should navigate to SEARCH_REPORT when route below is a multi-expense report with only one expense loaded', async () => {
        // Only one IOU action is loaded, so the actions alone look like a one-expense report. The server count says 2.
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${EXPENSE_REPORT_ID}`, {transactionCount: 2});
        await waitForBatchedUpdates();

        // Given the RHP shows a multi-expense report whose loaded actions look like one expense, with the comment thread on top

        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'expense-report-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: EXPENSE_REPORT_ID},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: transactionThread,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${EXPENSE_REPORT_ID}`, {transactionCount: 1});
        await waitForBatchedUpdates();

        // Then a new screen is pushed, because the server count says the report below does not show this thread inline

        expect(mockSetParams).not.toHaveBeenCalled();
        expect(mockGoBack).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(
            ROUTES.SEARCH_REPORT.getRoute({
                reportID: TRANSACTION_THREAD_ID,
                reportActionID: ACTION_ID,
                backTo: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
            }),
        );
    });

    it('should navigate to SEARCH_REPORT when the one-expense report below is the money request report page from Spend > Reports', () => {
        // Given a one-expense report opened from Spend > Reports, which uses the money request report page, with the comment thread on top

        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'expense-report-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_MONEY_REQUEST_REPORT,
                                params: {reportID: EXPENSE_REPORT_ID},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: transactionThread,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then a new screen is pushed as today, because the money request report page cannot be pointed at the transaction thread

        expect(mockSetParams).not.toHaveBeenCalled();
        expect(mockGoBack).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(
            ROUTES.SEARCH_REPORT.getRoute({
                reportID: TRANSACTION_THREAD_ID,
                reportActionID: ACTION_ID,
                backTo: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
            }),
        );
    });

    it('should pop thread and setParams on route below when route below matches ancestor reportID directly', () => {
        // Given the RHP shows the parent chat itself below the comment thread
        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'parent-chat-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: 'chat_123'},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: normalChat,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then the screen below is reused and the thread is popped, as before this change

        expect(mockSetParams).toHaveBeenCalledWith(expect.objectContaining({reportActionID: ACTION_ID}), 'parent-chat-route-key', 'rhp-state-key');
        expect(mockGoBack).toHaveBeenCalledTimes(1);
        expect(mockNavigate).not.toHaveBeenCalled();
    });

    it('should navigate to SEARCH_REPORT when route below is an unrelated report', () => {
        // Given the screen below the thread is an unrelated report
        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'unrelated-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: 'unrelated_999'},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: transactionThread,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then a new screen is pushed, as before this change

        expect(mockSetParams).not.toHaveBeenCalled();
        expect(mockGoBack).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(
            ROUTES.SEARCH_REPORT.getRoute({
                reportID: TRANSACTION_THREAD_ID,
                reportActionID: ACTION_ID,
                backTo: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
            }),
        );
    });

    it('should navigate to SEARCH_REPORT when ancestor is a non-transaction-thread whose parentReportID matches route below', () => {
        const nonTransactionChildReport: Report = {
            reportID: 'child_chat_456',
            parentReportID: EXPENSE_REPORT_ID,
            type: CONST.REPORT.TYPE.CHAT,
        };

        // Given the screen below is the parent of a report that is not a transaction thread

        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 1,
                        routes: [
                            {
                                key: 'expense-report-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: EXPENSE_REPORT_ID},
                            },
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: nonTransactionChildReport,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then a new screen is pushed, because only a transaction thread is shown inline by its parent

        expect(mockSetParams).not.toHaveBeenCalled();
        expect(mockGoBack).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(
            ROUTES.SEARCH_REPORT.getRoute({
                reportID: 'child_chat_456',
                reportActionID: ACTION_ID,
                backTo: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
            }),
        );
    });

    it('should navigate to SEARCH_REPORT when there is no route below (single screen in RHP)', () => {
        // Given the comment thread is the only screen in the RHP
        mockGetRootState.mockReturnValue({
            routes: [
                {
                    name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR,
                    state: {
                        key: 'rhp-state-key',
                        index: 0,
                        routes: [
                            {
                                key: 'thread-route-key',
                                name: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
                                params: {reportID: COMMENT_THREAD_ID},
                            },
                        ],
                    },
                },
            ],
            key: 'root-key',
            routeNames: [],
            routesCount: 1,
            stale: false,
            type: 'stack',
        });

        // When the user taps the parent comment

        navigateToLinkedReportAction(
            {
                report: transactionThread,
                reportAction: parentCommentAction,
                shouldDisplayNewMarker: false,
            },
            true,
            true,
            false,
        );

        // Then a new screen is pushed, because there is nothing below to reuse

        expect(mockSetParams).not.toHaveBeenCalled();
        expect(mockGoBack).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(
            ROUTES.SEARCH_REPORT.getRoute({
                reportID: TRANSACTION_THREAD_ID,
                reportActionID: ACTION_ID,
                backTo: SCREENS.RIGHT_MODAL.SEARCH_REPORT,
            }),
        );
    });
});

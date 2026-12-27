import type {ReportActionsReadinessSignals} from '@hooks/useReportActionsListModel';

import {computeReportActionsSkeletonState} from '@pages/inbox/report/ReportActionsListContext';

import CONST from '@src/CONST';
import type * as OnyxTypes from '@src/types/onyx';

const report: OnyxTypes.Report = {
    reportID: '1234',
    reportName: 'Test report',
    ownerAccountID: 1,
};

const unreadReport: OnyxTypes.Report = {
    ...report,
    lastReadTime: '2026-01-01 00:00:00.000',
    lastVisibleActionCreated: '2026-01-02 00:00:00.000',
    lastMessageText: 'Unread message',
    lastActorAccountID: 2,
};

const readReport: OnyxTypes.Report = {
    ...report,
    lastReadTime: '2026-01-02 00:00:00.000',
    lastVisibleActionCreated: '2026-01-01 00:00:00.000',
    lastMessageText: 'Read message',
    lastActorAccountID: 2,
};

function createReadinessSignals(overrides: Partial<ReportActionsReadinessSignals> = {}): ReportActionsReadinessSignals {
    return {
        report,
        isOffline: false,
        reportActionIDFromRoute: undefined,
        transactionThreadReport: undefined,
        isReportArchived: false,
        isReportTransactionThread: false,
        shouldWaitForUnreadAnchor: true,
        isReportLoadPending: false,
        isLoadingOlderReportActions: false,
        hasLoadingOlderReportActionsError: false,
        hasOnceLoadedReportActions: false,
        isLoadingInitialReportActions: false,
        isPreMountedDraft: false,
        isLoadingApp: false,
        reportActionsLength: 0,
        oldestReportActionID: undefined,
        hasOlderActions: false,
        hasNewerActions: false,
        oldestUnreadReportAction: undefined,
        isSingleExpenseReport: false,
        isMissingReportActions: true,
        hasCreatedAction: false,
        hasVisibleReportActionsData: false,
        derivedIsEmptyReport: undefined,
        hasUnreadConciergeMessageFromOthers: false,
        ...overrides,
    };
}

describe('computeReportActionsSkeletonState', () => {
    it('keeps a displayed unread action visible while its report refreshes', () => {
        // Given a cached unread action has already been displayed before reconnecting.
        const signals = createReadinessSignals({
            report: unreadReport,
            hasOnceLoadedReportActions: true,
            reportActionsLength: 1,
            isMissingReportActions: false,
            isReportLoadPending: true,
            isLoadingInitialReportActions: true,
        });

        // When OpenReport refreshes that report after reconnecting, while the guard is already showing the list.
        const state = computeReportActionsSkeletonState(signals, true);

        // Then the existing list keeps its viewport instead of remounting behind a skeleton.
        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('keeps a new mount of an unread report gated while OpenReport is pending, even after an earlier load', () => {
        // Given the report loaded earlier in this session, but only its newest action is cached now and it has unread messages.
        const signals = createReadinessSignals({
            report: unreadReport,
            hasOnceLoadedReportActions: true,
            reportActionsLength: 1,
            isMissingReportActions: false,
            isReportLoadPending: true,
            isLoadingInitialReportActions: true,
        });

        // When the report is opened again online and its list has not been displayed by this mount yet.
        const state = computeReportActionsSkeletonState(signals, false);

        // Then the skeleton waits for OpenReport so the list can mount at the first unread message instead of the newest one.
        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('shows the app-load skeleton on a new mount but not once the list has been displayed', () => {
        // Given an app load is pending online for a report that loaded earlier in this session.
        const signals = createReadinessSignals({
            report: readReport,
            hasOnceLoadedReportActions: true,
            reportActionsLength: 2,
            isMissingReportActions: false,
            isLoadingApp: true,
        });

        // When the guard has not shown the list yet, and when it already shows it (an app load resuming on reconnect).
        const newMountState = computeReportActionsSkeletonState(signals, false);
        const displayedState = computeReportActionsSkeletonState(signals, true);

        // Then only the new mount waits, so a list on screen is never replaced and keeps its scroll position.
        expect(newMountState.shouldShowLoadingSkeleton).toBe(true);
        expect(displayedState.shouldShowLoadingSkeleton).toBe(false);
    });

    it('shows the loading skeleton for a pending OpenReport matching this report', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                isReportLoadPending: true,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('does not show the loading skeleton when no OpenReport matching this report is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                isReportLoadPending: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('does not show the loading skeleton for a pending OpenReport while offline', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                isOffline: true,
                isReportLoadPending: true,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('releases the loading skeleton after a terminal OpenReport failure', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                isReportLoadPending: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('releases the unread initial load when no report load is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                isMissingReportActions: false,
                reportActionsLength: 1,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('preserves the unread initial load before OpenReport enters the queue', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                isMissingReportActions: false,
                reportActionsLength: 1,
                isReportLoadPending: false,
                isLoadingInitialReportActions: undefined,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('preserves a top-aligned unread initial load before OpenReport enters the queue', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                shouldWaitForUnreadAnchor: false,
                isMissingReportActions: false,
                reportActionsLength: 1,
                isReportLoadPending: false,
                isLoadingInitialReportActions: undefined,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('releases a top-aligned unread initial load after a terminal OpenReport failure', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                shouldWaitForUnreadAnchor: false,
                isMissingReportActions: false,
                reportActionsLength: 1,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('keeps a partially cached unread report gated while its OpenReport is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                isMissingReportActions: false,
                reportActionsLength: 2,
                isReportLoadPending: true,
                isLoadingInitialReportActions: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('preserves the unread initial load when the report load is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: unreadReport,
                shouldWaitForUnreadAnchor: false,
                isMissingReportActions: false,
                reportActionsLength: 1,
                isReportLoadPending: true,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('releases the linked message skeleton when no report load is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionIDFromRoute: '5678',
                isMissingReportActions: false,
                reportActionsLength: 2,
                isReportLoadPending: false,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(false);
    });

    it('preserves the linked message skeleton when the report load is pending', () => {
        const state = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionIDFromRoute: '5678',
                isMissingReportActions: false,
                reportActionsLength: 2,
                isReportLoadPending: true,
            }),
        );

        expect(state.shouldShowLoadingSkeleton).toBe(true);
    });

    it('shows the list for a window whose only cached action is hidden once its report load settles', () => {
        // Given a cached window holding only an obsolete survey that the list hides, with no older or newer pages.
        const hiddenOnlySignals = {
            report: readReport,
            hasOnceLoadedReportActions: true,
            reportActionsLength: 1,
            isMissingReportActions: true,
            hasVisibleReportActionsData: true,
        };

        // When OpenReport is still pending, and when it has settled (for example after a failed refresh).
        const pendingState = computeReportActionsSkeletonState(createReadinessSignals({...hiddenOnlySignals, isReportLoadPending: true}));
        const settledState = computeReportActionsSkeletonState(createReadinessSignals(hiddenOnlySignals));

        // Then the skeleton waits only while the load is pending, so it can't stay on screen once nothing more will arrive.
        expect(pendingState.shouldShowLoadingSkeleton).toBe(true);
        expect(settledState.shouldShowLoadingSkeleton).toBe(false);
        expect(settledState.shouldShowDerivedTimingSkeleton).toBe(false);
    });

    it('waits for initial OpenReport on a read chat when CREATED action is not cached yet', () => {
        // Given a read chat with only newest actions cached (e.g. from OpenApp) and OpenReport still pending.
        const pendingBeforeOpenReport = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: true,
                isLoadingInitialReportActions: true,
            }),
        );
        expect(pendingBeforeOpenReport.shouldShowLoadingSkeleton).toBe(true);

        // When OpenReport finishes and delivers CREATED (or finishes on a long paginated chat without CREATED).
        const loadedWithCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 3,
                isMissingReportActions: false,
                hasCreatedAction: true,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );
        const loadedPaginatedWithoutCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 50,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );
        expect(loadedWithCreated.shouldShowLoadingSkeleton).toBe(false);
        expect(loadedPaginatedWithoutCreated.shouldShowLoadingSkeleton).toBe(false);
    });

    it.each([
        [CONST.REPORT.MIN_INITIAL_REPORT_ACTION_COUNT - 1, true],
        [CONST.REPORT.MIN_INITIAL_REPORT_ACTION_COUNT, false],
    ])('with %i cached messages and no CREATED, a read chat waits for OpenReport: %s', (reportActionsLength, shouldWait) => {
        // Given a read chat without its CREATED action in the cache
        const signals = createReadinessSignals({
            report: readReport,
            isReportLoadPending: true,
            isLoadingInitialReportActions: true,
            hasOnceLoadedReportActions: undefined,
            reportActionsLength,
            isMissingReportActions: false,
            hasVisibleReportActionsData: true,
        });

        // When the chat opens while OpenReport is still pending
        const state = computeReportActionsSkeletonState(signals);

        // Then it waits only when the welcome header would be in view, so the messages of a long chat show right away
        expect(state.shouldShowLoadingSkeleton).toBe(shouldWait);
        expect(state.shouldShowDerivedTimingSkeleton).toBe(false);
    });

    it('renders immediately when CREATED is already cached or when offline or already displayed', () => {
        const cachedWithCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: true,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: true,
            }),
        );
        const offlineWithoutCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                isOffline: true,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: true,
            }),
        );
        const alreadyDisplayed = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: true,
            }),
            true,
        );

        expect(cachedWithCreated.shouldShowLoadingSkeleton).toBe(false);
        expect(offlineWithoutCreated.shouldShowLoadingSkeleton).toBe(false);
        expect(alreadyDisplayed.shouldShowLoadingSkeleton).toBe(false);
    });

    it('releases the skeleton on OpenReport failure, when reopened after first load, on deep link settle, and for report types without CREATED', () => {
        const failedOpenReport = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );
        const reopenedAfterFirstLoad = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: true,
                isLoadingInitialReportActions: true,
            }),
        );
        const deepLinkPending = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionIDFromRoute: '5678',
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: true,
                isLoadingInitialReportActions: true,
            }),
        );
        const deepLinkSettled = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionIDFromRoute: '5678',
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );
        const archivedWithoutCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                isReportArchived: true,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );
        const transactionThreadWithoutCreated = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                isReportTransactionThread: true,
                reportActionsLength: 2,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: true,
                isReportLoadPending: false,
                isLoadingInitialReportActions: false,
            }),
        );

        expect(failedOpenReport.shouldShowLoadingSkeleton).toBe(false);
        expect(reopenedAfterFirstLoad.shouldShowLoadingSkeleton).toBe(false);
        expect(deepLinkPending.shouldShowLoadingSkeleton).toBe(true);
        expect(deepLinkSettled.shouldShowLoadingSkeleton).toBe(false);
        expect(archivedWithoutCreated.shouldShowLoadingSkeleton).toBe(false);
        expect(transactionThreadWithoutCreated.shouldShowLoadingSkeleton).toBe(false);
    });

    it('holds the skeleton on cold open before ReportFetchHandler writes loading state, and releases pre-mounted drafts', () => {
        const coldOpenFirstRender = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 3,
                isMissingReportActions: false,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: false,
                isLoadingInitialReportActions: undefined,
                isPreMountedDraft: false,
            }),
        );
        const preMountedDraft = computeReportActionsSkeletonState(
            createReadinessSignals({
                report: readReport,
                reportActionsLength: 0,
                isMissingReportActions: true,
                hasVisibleReportActionsData: true,
                hasCreatedAction: false,
                hasOnceLoadedReportActions: false,
                isReportLoadPending: false,
                isLoadingInitialReportActions: true,
                isPreMountedDraft: true,
            }),
        );

        expect(coldOpenFirstRender.shouldShowLoadingSkeleton).toBe(true);
        expect(preMountedDraft.shouldShowLoadingSkeleton).toBe(false);
    });
});

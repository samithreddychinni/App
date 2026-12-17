import useOnyxState from '@hooks/useOnyxState';

import NotificationPermission from '@libs/Notification/notificationPermission';
import type {NotificationPermissionStatus} from '@libs/Notification/notificationPermission/types';
import {isAddCommentAction} from '@libs/ReportActionsUtils';
import {isChatThread, isConciergeChatReport} from '@libs/ReportUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Report, ReportAction} from '@src/types/onyx';

import type {OnyxEntry} from 'react-native-onyx';

import {useEffect, useState} from 'react';

function isAcceptedUserComment(action: OnyxEntry<ReportAction>, currentUserAccountID: number): boolean {
    return isAddCommentAction(action) && action.actorAccountID === currentUserAccountID && !action.isOptimisticAction && action.pendingAction !== CONST.RED_BRICK_ROAD_PENDING_ACTION.ADD;
}

function useShouldShowEnableNotificationsBanner(report: OnyxEntry<Report>, currentUserAccountID: number): boolean {
    const isEligibleForBanner = useOnyxState((state) => {
        const conciergeReportID = state[ONYXKEYS.CONCIERGE_REPORT_ID];
        const isConciergeThread = !!conciergeReportID && report?.parentReportID === conciergeReportID && isChatThread(report);
        if ((!isConciergeChatReport(report, conciergeReportID) && !isConciergeThread) || !currentUserAccountID) {
            return false;
        }
        if (state[ONYXKEYS.RAM_ONLY_HAS_DISMISSED_CONCIERGE_NOTIFICATION_BANNER]) {
            return false;
        }
        const conciergeActions = state[`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${conciergeReportID}`];
        const threadActions = isConciergeThread ? state[`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${report?.reportID}`] : undefined;
        // Only acknowledged adds count; later edits, deletions or their errors must not undo eligibility.
        return (
            Object.values(conciergeActions ?? {}).some((action) => isAcceptedUserComment(action, currentUserAccountID)) ||
            Object.values(threadActions ?? {}).some((action) => isAcceptedUserComment(action, currentUserAccountID))
        );
    });
    // Reserve the banner's space before the report list makes its initial scroll-to-end measurement.
    const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionStatus>(() => NotificationPermission.getStatusSync());

    useEffect(() => {
        if (!isEligibleForBanner) {
            return;
        }
        let isMounted = true;
        const checkStatus = () => {
            NotificationPermission.getStatus().then((status) => {
                if (!isMounted) {
                    return;
                }
                setPermissionStatus(status);
            });
        };
        checkStatus();
        // Permission can change in the browser's site settings while the tab stays open, so re-probe on focus.
        const canListen = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
        if (canListen) {
            window.addEventListener('focus', checkStatus);
        }
        return () => {
            isMounted = false;
            if (canListen) {
                window.removeEventListener('focus', checkStatus);
            }
        };
    }, [isEligibleForBanner]);

    return isEligibleForBanner && permissionStatus === 'default';
}

export default useShouldShowEnableNotificationsBanner;

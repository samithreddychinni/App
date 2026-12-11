import {renderHook as renderHookBase, waitFor} from '@testing-library/react-native';

import {CurrentUserPersonalDetailsContext} from '@components/CurrentUserPersonalDetailsProvider';

import type {NotificationPermissionStatus} from '@libs/Notification/notificationPermission/types';

import useShouldShowEnableNotificationsBanner from '@pages/inbox/report/useShouldShowEnableNotificationsBanner';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Report, ReportAction} from '@src/types/onyx';

import type {ReactNode} from 'react';

import {createElement} from 'react';
import Onyx from 'react-native-onyx';

const CONCIERGE_REPORT_ID = '1';
const OTHER_REPORT_ID = '2';

const conciergeReport = {reportID: CONCIERGE_REPORT_ID} as Report;
const otherReport = {reportID: OTHER_REPORT_ID} as Report;

const CURRENT_USER_ACCOUNT_ID = 100;
const REPORT_ACTIONS_KEY = `${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${CONCIERGE_REPORT_ID}` as const;

const buildComment = (actorAccountID: number, errors?: ReportAction['errors']) =>
    ({
        reportActionID: '10',
        actionName: CONST.REPORT.ACTIONS.TYPE.ADD_COMMENT,
        actorAccountID,
        errors,
        message: [{type: 'COMMENT', html: 'Hi', text: 'Hi'}],
    }) as ReportAction;

function Wrapper({children}: {children: ReactNode}) {
    return createElement(CurrentUserPersonalDetailsContext.Provider, {value: {accountID: CURRENT_USER_ACCOUNT_ID}}, children);
}

const renderHook = <T>(callback: () => T) => renderHookBase(callback, {wrapper: Wrapper});

let mockCurrentPermission: NotificationPermissionStatus = 'default';

jest.mock('@libs/Notification/notificationPermission', () => ({
    __esModule: true,
    default: {
        getStatusSync: () => mockCurrentPermission,
        getStatus: () => Promise.resolve(mockCurrentPermission),
        request: () => Promise.resolve(mockCurrentPermission),
    },
}));

describe('useShouldShowEnableNotificationsBanner', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        mockCurrentPermission = 'default';
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.CONCIERGE_REPORT_ID, CONCIERGE_REPORT_ID);
        await Onyx.set(REPORT_ACTIONS_KEY, {
            '10': buildComment(CURRENT_USER_ACCOUNT_ID),
        });
    });

    it('returns false when the report is undefined', async () => {
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(undefined));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns false in a non-Concierge report', async () => {
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(otherReport));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns false when the user has already dismissed the banner this session', async () => {
        await Onyx.set(ONYXKEYS.RAM_ONLY_HAS_DISMISSED_CONCIERGE_NOTIFICATION_BANNER, true);
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns false when notifications are already granted', async () => {
        mockCurrentPermission = 'granted';
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));
        // Give the async probe a tick to resolve, then assert it stays false.
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns false when notifications are denied', async () => {
        mockCurrentPermission = 'denied';
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('returns true in the Concierge report when permission is default and not dismissed', async () => {
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));
        await waitFor(() => expect(result.current).toBe(true));
    });

    it.each([
        ['there are no report actions', null],
        ['Concierge has sent a message but the user has not', {'10': buildComment(CONST.ACCOUNT_ID.CONCIERGE)}],
        [
            "the user's only message failed to send",
            {
                '10': buildComment(CURRENT_USER_ACCOUNT_ID, {
                    error: 'genericAddCommentFailureMessage',
                }),
            },
        ],
    ])('returns false when %s', async (_, actions) => {
        // Given a Concierge chat where no message from the user has reached Concierge
        await Onyx.set(REPORT_ACTIONS_KEY, actions);

        // When the footer asks whether to show the banner
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));

        // Then there is no response to be notified about yet
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('turns true once the user sends their first message', async () => {
        // Given an open Concierge chat where the user has not sent anything yet
        await Onyx.set(REPORT_ACTIONS_KEY, null);
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));
        expect(result.current).toBe(false);

        // When the optimistic comment of their first message is written
        await Onyx.merge(REPORT_ACTIONS_KEY, {
            '10': buildComment(CURRENT_USER_ACCOUNT_ID),
        });

        // Then the banner appears, because a response is now on its way
        await waitFor(() => expect(result.current).toBe(true));
    });

    it('shows the Concierge banner on the initial render so the chat opens with its final viewport height', () => {
        // Given notification permission has not been decided and the Concierge report is already known.
        mockCurrentPermission = 'default';

        // When Concierge opens, the list and footer measure their initial layout together.
        const {result} = renderHook(() => useShouldShowEnableNotificationsBanner(conciergeReport));

        // Then the banner must occupy space before the list positions itself at the latest message.
        expect(result.current).toBe(true);
    });
});

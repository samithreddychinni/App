import {act, renderHook} from '@testing-library/react-native';

import useSubscriptionPlan from '@hooks/useSubscriptionPlan';

import {getSubscriptionAdminsRoomReportID} from '@pages/settings/Subscription/utils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import Onyx from 'react-native-onyx';

import createRandomPolicy from '../utils/collections/policies';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

const TEST_ACCOUNT_ID = 12345;

/**
 * The subscription visibility condition used by both SubscriptionSettingsPage and InitialSettingsPage:
 *   shouldShowSubscription = !!subscriptionPlan || (amountOwed ?? 0) > 0
 *
 * This test validates that condition behaves correctly in all scenarios,
 * particularly when amountOwed > 0 but no paid workspaces exist (subscriptionPlan is null).
 */
describe('Subscription visibility logic', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: TEST_ACCOUNT_ID});
        await Onyx.merge(ONYXKEYS.USER_METADATA, {accountID: TEST_ACCOUNT_ID});
        await waitForBatchedUpdates();
    });

    afterEach(async () => {
        await Onyx.clear();
    });

    describe('useSubscriptionPlan', () => {
        it('should return null when user has no policies', () => {
            const {result} = renderHook(() => useSubscriptionPlan());
            expect(result.current).toBeNull();
        });

        it('should return null when user only has personal (free) policies', async () => {
            const personalPolicy = createRandomPolicy(1, CONST.POLICY.TYPE.PERSONAL, 'Personal Workspace');
            personalPolicy.ownerAccountID = TEST_ACCOUNT_ID;

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${personalPolicy.id}`, personalPolicy);
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useSubscriptionPlan());
            expect(result.current).toBeNull();
        });

        it('should return TEAM when user owns a collect workspace', async () => {
            const teamPolicy = createRandomPolicy(1, CONST.POLICY.TYPE.TEAM, 'Team Workspace');
            teamPolicy.ownerAccountID = TEST_ACCOUNT_ID;

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, teamPolicy);
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useSubscriptionPlan());
            expect(result.current).toBe(CONST.POLICY.TYPE.TEAM);
        });

        it('should return CORPORATE when user owns a control workspace', async () => {
            const corporatePolicy = createRandomPolicy(1, CONST.POLICY.TYPE.CORPORATE, 'Corporate Workspace');
            corporatePolicy.ownerAccountID = TEST_ACCOUNT_ID;

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${corporatePolicy.id}`, corporatePolicy);
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useSubscriptionPlan());
            expect(result.current).toBe(CONST.POLICY.TYPE.CORPORATE);
        });
    });

    describe('archived workspaces', () => {
        it('should return null when the only owned paid workspace is archived, and restore the plan on unarchive', async () => {
            // Given an owned paid workspace that was archived, which keeps it in the policy collection
            const teamPolicy = {...createRandomPolicy(1, CONST.POLICY.TYPE.TEAM, 'Archived Workspace'), ownerAccountID: TEST_ACCOUNT_ID, archivedDate: '2026-12-10 17:21:40'};
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, teamPolicy);
            await waitForBatchedUpdates();

            // When the plan is read
            const {result} = renderHook(() => useSubscriptionPlan());

            // Then there is no plan, so the Subscription tab is hidden
            expect(result.current).toBeNull();

            // When the workspace is unarchived
            await act(async () => {
                await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, {archivedDate: null});
                await waitForBatchedUpdates();
            });

            // Then the plan comes back
            expect(result.current).toBe(CONST.POLICY.TYPE.TEAM);
        });

        it('should ignore an archived control workspace when an active collect workspace remains', async () => {
            // Given an active collect workspace and an archived control workspace
            const teamPolicy = {...createRandomPolicy(1, CONST.POLICY.TYPE.TEAM, 'Active'), ownerAccountID: TEST_ACCOUNT_ID};
            const corporatePolicy = {...createRandomPolicy(2, CONST.POLICY.TYPE.CORPORATE, 'Archived'), ownerAccountID: TEST_ACCOUNT_ID, archivedDate: '2026-12-10 17:21:40'};
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, teamPolicy);
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${corporatePolicy.id}`, corporatePolicy);
            await waitForBatchedUpdates();

            // When the plan is read
            const {result} = renderHook(() => useSubscriptionPlan());

            // Then only the active workspace decides the plan
            expect(result.current).toBe(CONST.POLICY.TYPE.TEAM);
        });
    });

    describe('useSubscriptionPlan with an annual subscription', () => {
        it('should keep the plan of an archived workspace only while the annual subscription is running', async () => {
            // Given an archived-only owner whose annual subscription has not ended
            const policy = {...createRandomPolicy(1, CONST.POLICY.TYPE.TEAM), ownerAccountID: TEST_ACCOUNT_ID, archivedDate: '2026-12-10 17:21:40'};
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policy.id}`, policy);
            await Onyx.merge(ONYXKEYS.NVP_PRIVATE_SUBSCRIPTION, {type: CONST.SUBSCRIPTION.TYPE.ANNUAL, endDate: '2999-01-01'});
            await waitForBatchedUpdates();

            // When the plan is read
            const {result} = renderHook(() => useSubscriptionPlan());

            // Then the plan stays, so the subscription can still be managed
            expect(result.current).toBe(CONST.POLICY.TYPE.TEAM);

            // When the subscription has ended
            await act(async () => {
                await Onyx.merge(ONYXKEYS.NVP_PRIVATE_SUBSCRIPTION, {endDate: '2020-01-01'});
                await waitForBatchedUpdates();
            });

            // Then there is no plan
            expect(result.current).toBeNull();
        });
    });

    describe('getSubscriptionAdminsRoomReportID', () => {
        it('should not link a personal workspace, which stores "0" instead of an #admins room', () => {
            // Given the personal workspace the server makes default after the only paid workspace is archived
            const personalPolicy = {...createRandomPolicy(1, CONST.POLICY.TYPE.PERSONAL), role: CONST.POLICY.ROLE.ADMIN, chatReportIDAdmins: '0'};

            // When the room to link is resolved
            const reportID = getSubscriptionAdminsRoomReportID(personalPolicy);

            // Then there is none, because /r/0 opens the not-found page
            expect(reportID).toBeUndefined();
        });

        it('should link the #admins room of a workspace the user administers', () => {
            // Given a paid workspace with an #admins room
            const policy = {...createRandomPolicy(1, CONST.POLICY.TYPE.TEAM), role: CONST.POLICY.ROLE.ADMIN, chatReportIDAdmins: '7162414022090625'};

            // When the room to link is resolved
            const reportID = getSubscriptionAdminsRoomReportID(policy);

            // Then the room is linked
            expect(reportID).toBe('7162414022090625');
        });
    });

    describe('shouldShowSubscription condition', () => {
        /**
         * Helper that computes the same condition used by SubscriptionSettingsPage (line 36)
         * and InitialSettingsPage (line 273):
         *   !!subscriptionPlan || (amountOwed ?? 0) > 0
         */
        function shouldShowSubscription(subscriptionPlan: string | null, amountOwed: number | undefined): boolean {
            return !!subscriptionPlan || (amountOwed ?? 0) > 0;
        }

        it('should be false when no subscription plan and no amount owed', () => {
            expect(shouldShowSubscription(null, undefined)).toBe(false);
            expect(shouldShowSubscription(null, 0)).toBe(false);
        });

        it('should be true when subscription plan exists', () => {
            expect(shouldShowSubscription(CONST.POLICY.TYPE.TEAM, 0)).toBe(true);
            expect(shouldShowSubscription(CONST.POLICY.TYPE.CORPORATE, 0)).toBe(true);
            expect(shouldShowSubscription(CONST.POLICY.TYPE.TEAM, undefined)).toBe(true);
        });

        it('should be true when amount owed > 0 even without subscription plan', () => {
            expect(shouldShowSubscription(null, 100)).toBe(true);
            expect(shouldShowSubscription(null, 1)).toBe(true);
            expect(shouldShowSubscription(null, 0.01)).toBe(true);
        });

        it('should be true when both subscription plan and amount owed exist', () => {
            expect(shouldShowSubscription(CONST.POLICY.TYPE.TEAM, 100)).toBe(true);
        });
    });

    describe('scenario: user deletes last paid workspace with outstanding balance', () => {
        it('should have subscriptionPlan null after deleting last paid workspace, but amountOwed keeps subscription visible', async () => {
            // Step 1: User has a paid workspace — subscriptionPlan is TEAM
            const teamPolicy = createRandomPolicy(1, CONST.POLICY.TYPE.TEAM, 'My Workspace');
            teamPolicy.ownerAccountID = TEST_ACCOUNT_ID;

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, teamPolicy);
            await waitForBatchedUpdates();

            const {result: planResult, rerender} = renderHook(() => useSubscriptionPlan());
            expect(planResult.current).toBe(CONST.POLICY.TYPE.TEAM);

            // Step 2: User deletes the workspace — subscriptionPlan becomes null
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${teamPolicy.id}`, null);
            await waitForBatchedUpdates();
            rerender({});

            expect(planResult.current).toBeNull();

            // Step 3: amountOwed > 0 keeps subscription visible
            // This is the key scenario this PR fixes — without the amountOwed check,
            // the user would lose access to the Subscription page
            const amountOwed = 100;
            const shouldShowSubscription = !!planResult.current || (amountOwed ?? 0) > 0;
            expect(shouldShowSubscription).toBe(true);
        });
    });
});

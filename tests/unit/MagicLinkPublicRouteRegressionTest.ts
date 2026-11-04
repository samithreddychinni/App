import {waitForUserSignIn} from '@libs/actions/Session';
import isPublicScreenRoute from '@libs/isPublicScreenRoute';

import ONYXKEYS from '@src/ONYXKEYS';

import Onyx from 'react-native-onyx';

import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

Onyx.init({keys: ONYXKEYS});

describe('isPublicScreenRoute', () => {
    it('matches a magic link that carries exitTo', () => {
        // Given magic link routes as getRouteFromLink returns them, with a query string or a fragment
        // When they are classified
        // Then they count as public, so openReportFromDeepLink leaves them to ValidateLoginPage
        expect(isPublicScreenRoute('v/12345/abcdef?exitTo=r%2F987654')).toBe(true);
        expect(isPublicScreenRoute('/v/12345/abcdef?exitTo=r/987654')).toBe(true);
        expect(isPublicScreenRoute('v/12345/abcdef#hash')).toBe(true);
        expect(isPublicScreenRoute('v/12345/abcdef')).toBe(true);
    });

    it('does not match protected routes', () => {
        // Given protected routes, with and without a query string
        // When they are classified
        // Then stripping the query does not make them public
        expect(isPublicScreenRoute('r/123456')).toBe(false);
        expect(isPublicScreenRoute('r/123456?exitTo=v/1/2')).toBe(false);
        expect(isPublicScreenRoute('settings/profile')).toBe(false);
    });
});

describe('waitForUserSignIn', () => {
    beforeEach(() => Onyx.clear().then(waitForBatchedUpdates));

    it('resolves every waiter when the user signs in', async () => {
        // Given two callers waiting for sign-in, like openReportFromDeepLink and handleExitToNavigation
        const resolved: number[] = [];
        const first = waitForUserSignIn().then(() => resolved.push(1));
        const second = waitForUserSignIn().then(() => resolved.push(2));

        // When the session gets an auth token
        await Onyx.merge(ONYXKEYS.SESSION, {authToken: 'token', email: 'user@test.com'});
        await waitForBatchedUpdates();
        await Promise.all([first, second]);

        // Then both waiters resolve, so the first one is not dropped
        expect(resolved.sort()).toEqual([1, 2]);
    });
});

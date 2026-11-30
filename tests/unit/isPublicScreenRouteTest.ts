import isPublicScreenRoute from '@libs/isPublicScreenRoute';

describe('isPublicScreenRoute', () => {
    it('matches a magic link that carries a query string or a fragment', () => {
        // Given magic link routes as getRouteFromLink returns them, with a query string or a fragment
        // When they are classified
        // Then they count as public, so openReportFromDeepLink leaves them to ValidateLoginPage
        expect(isPublicScreenRoute('v/123/ABCDEF?exitTo=r%2F456')).toBe(true);
        expect(isPublicScreenRoute('v/123/ABCDEF#x')).toBe(true);
        expect(isPublicScreenRoute('u/123/ABCDEF?x=1')).toBe(true);
        expect(isPublicScreenRoute('v/123/ABCDEF')).toBe(true);
    });

    it('does not match protected routes', () => {
        // Given protected routes, with and without a query string
        // When they are classified
        // Then dropping the query does not make them public
        expect(isPublicScreenRoute('r/123')).toBe(false);
        expect(isPublicScreenRoute('r/123?exitTo=v/1/2')).toBe(false);
        expect(isPublicScreenRoute('settings/profile')).toBe(false);
    });
});

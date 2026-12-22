import type * as LocationPermissionModule from '@pages/iou/request/step/IOURequestStepScan/LocationPermission';

jest.mock('react-native-permissions', () => ({
    RESULTS: {GRANTED: 'granted', DENIED: 'denied', UNAVAILABLE: 'unavailable', BLOCKED: 'blocked', LIMITED: 'limited'},
}));

// Jest resolves the bare path to the native file, so load the web one by name
const {getLocationPermission} = jest.requireActual<typeof LocationPermissionModule>('@pages/iou/request/step/IOURequestStepScan/LocationPermission/index.web.ts');

describe('getLocationPermission on web', () => {
    const originalGeolocation = navigator.geolocation;
    const originalPermissions = navigator.permissions;

    afterEach(() => {
        Object.defineProperty(navigator, 'geolocation', {value: originalGeolocation, configurable: true});
        Object.defineProperty(navigator, 'permissions', {value: originalPermissions, configurable: true});
    });

    it.each([
        ['the Permissions API is missing', undefined],
        ['the query method is missing', {}],
        [
            'the query throws',
            {
                query: () => {
                    throw new TypeError('Illegal invocation');
                },
            },
        ],
        ['the query rejects', {query: () => Promise.reject(new TypeError('unsupported'))}],
    ])('lets the location read run when geolocation exists but %s', async (_, permissions) => {
        // Given a browser that has geolocation but can't report its permission status
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        Object.defineProperty(navigator, 'permissions', {value: permissions, configurable: true});

        // When the permission is checked
        const status = await getLocationPermission();

        // Then it settles as granted, because the browser asks for consent on the read itself and the scan submit waits on this
        expect(status).toBe('granted');
    });

    it.each([
        ['granted', 'granted'],
        ['prompt', 'denied'],
        ['denied', 'blocked'],
    ])('maps the browser state %s to %s', async (state, expected) => {
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        Object.defineProperty(navigator, 'permissions', {value: {query: () => Promise.resolve({state})}, configurable: true});

        await expect(getLocationPermission()).resolves.toBe(expected);
    });

    it('is unavailable without geolocation', async () => {
        Object.defineProperty(navigator, 'geolocation', {value: undefined, configurable: true});

        await expect(getLocationPermission()).resolves.toBe('unavailable');
    });
});

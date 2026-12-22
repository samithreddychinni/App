import type * as LocationPermissionModule from '@pages/iou/request/step/IOURequestStepScan/LocationPermission';

jest.mock('react-native-permissions', () => ({
    RESULTS: {GRANTED: 'granted', DENIED: 'denied', UNAVAILABLE: 'unavailable', BLOCKED: 'blocked', LIMITED: 'limited'},
}));

// Jest resolves the bare path to the native file, so load the web one by name
function loadWebLocationPermission() {
    jest.resetModules();
    return jest.requireActual<typeof LocationPermissionModule>('@pages/iou/request/step/IOURequestStepScan/LocationPermission/index.web.ts');
}

describe('getLocationPermission on web', () => {
    const originalGeolocation = navigator.geolocation;
    const originalPermissions = navigator.permissions;

    afterEach(() => {
        Object.defineProperty(navigator, 'geolocation', {value: originalGeolocation, configurable: true});
        Object.defineProperty(navigator, 'permissions', {value: originalPermissions, configurable: true});
    });

    it('settles as unavailable when the Permissions API rejects the geolocation query', async () => {
        // Given a browser that has geolocation but rejects a geolocation query in the Permissions API
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        Object.defineProperty(navigator, 'permissions', {value: {query: () => Promise.reject(new TypeError('unsupported'))}, configurable: true});

        // When the permission is checked
        const {getLocationPermission} = loadWebLocationPermission();
        const status = await getLocationPermission();

        // Then it settles instead of hanging, because the scan submit waits on this before it goes out
        expect(status).toBe('unavailable');
    });

    it('resolves denied initially when navigator.permissions is undefined, then remembers granted after requestLocationPermission succeeds', async () => {
        Object.defineProperty(navigator, 'geolocation', {
            value: {
                getCurrentPosition: (success: PositionCallback) => {
                    success({coords: {latitude: 37.7749, longitude: -122.4194}} as GeolocationPosition);
                },
            },
            configurable: true,
        });
        Object.defineProperty(navigator, 'permissions', {value: undefined, configurable: true});

        const {getLocationPermission, requestLocationPermission} = loadWebLocationPermission();

        await expect(getLocationPermission()).resolves.toBe('denied');
        await expect(requestLocationPermission()).resolves.toBe('granted');
        await expect(getLocationPermission()).resolves.toBe('granted');
    });

    it('resolves denied when navigator.permissions.query is missing and requestLocationPermission fails', async () => {
        Object.defineProperty(navigator, 'geolocation', {
            value: {
                getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => {
                    error({code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3} as GeolocationPositionError);
                },
            },
            configurable: true,
        });
        Object.defineProperty(navigator, 'permissions', {value: {}, configurable: true});

        const {getLocationPermission, requestLocationPermission} = loadWebLocationPermission();

        await expect(requestLocationPermission()).resolves.toBe('blocked');
        await expect(getLocationPermission()).resolves.toBe('denied');
    });

    it('settles as unavailable when navigator.permissions.query throws synchronously', async () => {
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        Object.defineProperty(navigator, 'permissions', {
            value: {
                query: () => {
                    throw new TypeError('Illegal invocation');
                },
            },
            configurable: true,
        });

        const {getLocationPermission} = loadWebLocationPermission();
        await expect(getLocationPermission()).resolves.toBe('unavailable');
    });

    it('preserves existing Permissions API behavior when query resolves granted, prompt, or denied', async () => {
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        const {getLocationPermission} = loadWebLocationPermission();

        Object.defineProperty(navigator, 'permissions', {value: {query: () => Promise.resolve({state: 'granted'})}, configurable: true});
        await expect(getLocationPermission()).resolves.toBe('granted');

        Object.defineProperty(navigator, 'permissions', {value: {query: () => Promise.resolve({state: 'prompt'})}, configurable: true});
        await expect(getLocationPermission()).resolves.toBe('denied');

        Object.defineProperty(navigator, 'permissions', {value: {query: () => Promise.resolve({state: 'denied'})}, configurable: true});
        await expect(getLocationPermission()).resolves.toBe('blocked');
    });
});

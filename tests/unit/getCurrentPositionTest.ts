import getCurrentPosition from '@libs/getCurrentPosition';

const mockGetCurrentPositionAsync = jest.fn();
const mockRequestForegroundPermissionsAsync = jest.fn();

jest.mock('expo-location', () => ({
    PermissionStatus: {
        GRANTED: 'granted',
        DENIED: 'denied',
    },
    getCurrentPositionAsync: (...args: unknown[]) => mockGetCurrentPositionAsync(...args),
    requestForegroundPermissionsAsync: (...args: unknown[]) => mockRequestForegroundPermissionsAsync(...args),
}));

jest.mock('@libs/getCurrentPosition/getGeolocationError', () => () => ({
    code: 1,
    message: 'mock error',
}));

describe('getCurrentPosition', () => {
    const originalGeolocation = navigator.geolocation;

    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        Object.defineProperty(navigator, 'geolocation', {value: originalGeolocation, configurable: true});
    });

    it('falls back to getCurrentPositionAsync when requestForegroundPermissionsAsync rejects and navigator.geolocation exists', async () => {
        Object.defineProperty(navigator, 'geolocation', {value: {}, configurable: true});
        mockRequestForegroundPermissionsAsync.mockRejectedValue(new Error('navigator.permissions API is not available'));
        const position = {coords: {latitude: 37.7749, longitude: -122.4194}};
        mockGetCurrentPositionAsync.mockResolvedValue(position);

        const success = jest.fn();
        const error = jest.fn();

        await getCurrentPosition(success, error);

        expect(mockGetCurrentPositionAsync).toHaveBeenCalled();
        expect(success).toHaveBeenCalledWith(position);
        expect(error).not.toHaveBeenCalled();
    });

    it('reports an error when requestForegroundPermissionsAsync rejects and navigator.geolocation is missing', async () => {
        Object.defineProperty(navigator, 'geolocation', {value: undefined, configurable: true});
        mockRequestForegroundPermissionsAsync.mockRejectedValue(new Error('navigator.permissions API is not available'));

        const error = jest.fn();

        await getCurrentPosition(jest.fn(), error);

        expect(error).toHaveBeenCalled();
        expect(mockGetCurrentPositionAsync).not.toHaveBeenCalled();
    });
});

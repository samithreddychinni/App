import {renderHook, waitFor} from '@testing-library/react-native';

import type * as UseWebCameraModule from '@hooks/useWebCamera.web.ts';

jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));

// Jest resolves the bare path to the native file, so load the web one by name. The camera permission is preloaded on import
function loadUseWebCamera() {
    return jest.requireActual<typeof UseWebCameraModule>('@hooks/useWebCamera.web.ts').default;
}

describe('useWebCamera on web', () => {
    const originalPermissions = navigator.permissions;

    afterEach(() => {
        Object.defineProperty(navigator, 'permissions', {value: originalPermissions, configurable: true});
    });

    it.each([
        ['the query method is missing', {}],
        [
            'the query throws',
            {
                query: () => {
                    throw new TypeError('Illegal invocation');
                },
            },
        ],
    ])('loads and settles as denied when %s', async (_, permissions) => {
        // Given a browser whose Permissions API exists but can't be queried
        Object.defineProperty(navigator, 'permissions', {value: permissions, configurable: true});

        // When the module preloads the camera permission and the hook reads it
        const useWebCamera = loadUseWebCamera();
        const {result} = renderHook(() => useWebCamera());

        // Then nothing throws, and the state is the same as for a rejected query
        await waitFor(() => expect(result.current.isQueriedPermissionState).toBe(true));
        expect(result.current.cameraPermissionState).toBe('denied');
    });
});

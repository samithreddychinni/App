import {renderHook} from '@testing-library/react-native';

import ScreenWrapperStatusContext from '@components/ScreenWrapper/ScreenWrapperStatusContext';

import useSyncFocus from '@hooks/useSyncFocus/useSyncFocusImplementation';

import type {ComponentRef, PropsWithChildren, RefObject} from 'react';
import type {View} from 'react-native';

import createMock from '../utils/createMock';

describe('useSyncFocus', () => {
    it('useSyncFocus should only focus if shouldSyncFocus is true', () => {
        const focusMock = jest.fn();
        const refMock: RefObject<ComponentRef<typeof View> | null> = {current: createMock<ComponentRef<typeof View>>({focus: focusMock})};

        // When useSyncFocus is rendered initially while shouldSyncFocus is false.
        const {rerender} = renderHook(
            ({ref = refMock, isFocused = true, shouldSyncFocus = false}: {isFocused?: boolean; shouldSyncFocus?: boolean; ref?: RefObject<ComponentRef<typeof View> | null>}) =>
                useSyncFocus(ref, isFocused, shouldSyncFocus),
            {initialProps: {}},
        );
        // Then the ref focus will not be called.
        expect(focusMock).not.toHaveBeenCalled();

        rerender({isFocused: false});
        expect(focusMock).not.toHaveBeenCalled();

        // When shouldSyncFocus and isFocused are true
        rerender({isFocused: true, shouldSyncFocus: true});

        // Then the ref focus will be called.
        expect(focusMock).toHaveBeenCalled();
    });

    it('useSyncFocus should not focus while the screen is covered by another screen', () => {
        const focusMock = jest.fn();
        const refMock: RefObject<ComponentRef<typeof View> | null> = {current: createMock<ComponentRef<typeof View>>({focus: focusMock})};
        let isScreenFocused = false;
        const wrapper = ({children}: PropsWithChildren) => (
            <ScreenWrapperStatusContext.Provider value={{didScreenTransitionEnd: true, isSafeAreaTopPaddingApplied: false, isSafeAreaBottomPaddingApplied: false, isScreenFocused}}>
                {children}
            </ScreenWrapperStatusContext.Provider>
        );

        // Given a Search row on a screen that the RHP covers, so a panel on top owns the keyboard focus
        const {rerender} = renderHook(({isFocused}: {isFocused: boolean}) => useSyncFocus(refMock, isFocused), {initialProps: {isFocused: false}, wrapper});

        // When the list behind the panel moves its focused row, e.g. after the data re-sorts
        rerender({isFocused: true});

        // Then the row doesn't take the focus away from the panel
        expect(focusMock).not.toHaveBeenCalled();

        // Given the screen is the top screen again
        isScreenFocused = true;
        rerender({isFocused: false});

        // When the user moves the focused row with the arrow keys
        rerender({isFocused: true});

        // Then the row gets the browser focus as before
        expect(focusMock).toHaveBeenCalledTimes(1);
    });
});

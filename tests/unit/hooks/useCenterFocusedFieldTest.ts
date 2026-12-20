import {act, renderHook} from '@testing-library/react-native';

import useCenterFocusedField from '@components/ReportActionItem/MoneyRequestViewFields/useCenterFocusedField/index.native';

import CONST from '@src/CONST';

import {TextInput} from 'react-native';

type ReopenArgs = [{current: {isFocused: () => boolean}}, () => void, boolean];

const mockUseScrollOnKeyboardReopen = jest.fn<void, ReopenArgs>();
const mockScrollToOffset = jest.fn();
const mockMeasure = (y: number) => (callback: (x: number, y: number, width: number, height: number) => void) => callback(0, y, 300, 100);
const mockScroller = {measureInWindow: mockMeasure(0), scrollTo: jest.fn()};
const mockList = {scrollToOffset: mockScrollToOffset, getNativeScrollRef: () => mockScroller, getAbsoluteLastScrollOffset: () => 500};

jest.mock('@hooks/useScrollOnKeyboardReopen', () => (...args: ReopenArgs) => mockUseScrollOnKeyboardReopen(...args));
jest.mock('@hooks/useKeyboardShownRef', () => () => ({current: true}));
jest.mock('@hooks/useSafeAreaPaddings', () => () => ({paddingBottom: 0}));
jest.mock('@pages/inbox/ActionListContext', () => ({useActionListContext: () => ({getListRef: () => ({current: mockList}), scrollOffsetRef: {current: 500}})}));
jest.mock('react-native-keyboard-controller', () => ({useKeyboardHandler: jest.fn()}));
jest.mock('react-native-worklets', () => ({scheduleOnRN: jest.fn()}));
jest.mock('react-native-reanimated', () => ({
    scrollTo: jest.fn(),
    useAnimatedRef: () => jest.fn(),
    useSharedValue: (value: unknown) => {
        let current = value;
        return {get: () => current, set: (next: unknown) => (current = next)};
    },
}));

const focusedInput = {id: 'focused'};

describe('useCenterFocusedField', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.clearAllMocks();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    function renderField(fieldContains: (node: unknown) => boolean) {
        const {result} = renderHook(() => useCenterFocusedField());
        // The scroller sits at the top of the screen and the field is far below its middle, so centering has to scroll
        Object.assign(result.current.fieldRef, {current: {measureInWindow: mockMeasure(1500), contains: fieldContains}});
        const [ref, scrollToInput, isActive] = mockUseScrollOnKeyboardReopen.mock.calls.at(-1) ?? [];
        return {ref, scrollToInput, isActive};
    }

    it('centers the field again when Android reopens the keyboard for it', () => {
        jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(focusedInput as never);
        const {ref, scrollToInput, isActive} = renderField((node) => node === focusedInput);

        expect(isActive).toBe(true);
        expect(ref?.current.isFocused()).toBe(true);

        act(() => {
            scrollToInput?.();
            jest.advanceTimersByTime(CONST.ANIMATION_IN_TIMING);
        });

        expect(mockScrollToOffset).toHaveBeenCalledTimes(1);
    });

    it('does not treat another input as this field being focused', () => {
        jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(focusedInput as never);
        const {ref} = renderField(() => false);
        expect(ref?.current.isFocused()).toBe(false);

        jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(null);
        expect(ref?.current.isFocused()).toBe(false);
    });
});

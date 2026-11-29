import type {ScrollWithKeyboard} from '@hooks/useKeyboardDrivenScroll/types';
import scrollToMultilineInputNative from '@pages/settings/Agents/scrollToMultilineInput/index.native';

// Import the web implementation explicitly: Jest resolves the platform-split module to index.native.ts.
const scrollToMultilineInputWeb = jest.requireActual<{default: typeof scrollToMultilineInputNative}>('@pages/settings/Agents/scrollToMultilineInput/index.ts').default;

describe('scrollToMultilineInput', () => {
    const mockScrollWithKeyboard: ScrollWithKeyboard = jest.fn();

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('native implementation', () => {
        it('calls scrollWithKeyboard with inputTopOffset when shouldScrollToMultilineInput is true', () => {
            // Given a scrollable layout on iOS or Android
            // When the prompt input asks to scroll to its offset
            scrollToMultilineInputNative(mockScrollWithKeyboard, true, 150);

            // Then the keyboard-driven scroll runs, because Android needs it as much as iOS to keep the submit button above the keyboard
            expect(mockScrollWithKeyboard).toHaveBeenCalledTimes(1);
            expect(mockScrollWithKeyboard).toHaveBeenCalledWith(150);
        });

        it('does not call scrollWithKeyboard when shouldScrollToMultilineInput is false', () => {
            // Given a layout that does not scroll
            // When the prompt input asks to scroll
            scrollToMultilineInputNative(mockScrollWithKeyboard, false, 150);

            // Then nothing scrolls, because there is nothing to move
            expect(mockScrollWithKeyboard).not.toHaveBeenCalled();
        });
    });

    describe('web implementation', () => {
        it('does not call scrollWithKeyboard even when shouldScrollToMultilineInput is true', () => {
            // Given web, where the browser already scrolls the focused input into view
            // When the prompt input asks to scroll
            scrollToMultilineInputWeb(mockScrollWithKeyboard, true, 150);

            // Then the web no-op does nothing
            expect(mockScrollWithKeyboard).not.toHaveBeenCalled();
        });
    });
});

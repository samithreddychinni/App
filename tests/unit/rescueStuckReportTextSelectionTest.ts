import CONST from '@src/CONST';

// jest-expo resolves the empty native file for the bare path, so load the web implementation directly.
const installRescueStuckReportTextSelection = jest.requireActual<{default: () => () => void}>('@libs/rescueStuckReportTextSelection/index.ts').default;

type CaretPosition = {offsetNode: Node; offset: number} | null;

describe('rescueStuckReportTextSelection', () => {
    let cleanup: (() => void) | undefined;
    let listElement: HTMLDivElement;
    let textNode: Text;
    let windowErrors: unknown[];

    // jsdom does not rethrow an error raised inside an event listener. It reports it as a window error event, which is what reaches Sentry in a browser.
    const onWindowError = (event: ErrorEvent) => {
        windowErrors.push(event.error);
        event.preventDefault();
    };

    function mockCaretPositionFromPoint(implementation: (x: number, y: number) => CaretPosition) {
        Object.defineProperty(document, 'caretPositionFromPoint', {value: jest.fn(implementation), configurable: true, writable: true});
    }

    function pressOnReportText() {
        listElement.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, button: 0, clientX: 10, clientY: 10}));
    }

    function moveWithButtonDown() {
        document.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, buttons: 1, clientX: 20, clientY: 20}));
    }

    beforeEach(() => {
        windowErrors = [];
        window.addEventListener('error', onWindowError);

        listElement = document.createElement('div');
        listElement.setAttribute('data-testid', CONST.TEST_ID.REPORT_ACTIONS_LIST);
        textNode = document.createTextNode('Hello world message');
        listElement.appendChild(textNode);
        document.body.appendChild(listElement);

        cleanup = installRescueStuckReportTextSelection();
    });

    afterEach(() => {
        cleanup?.();
        cleanup = undefined;
        window.removeEventListener('error', onWindowError);
        window.getSelection()?.removeAllRanges();
        document.body.innerHTML = '';
        Reflect.deleteProperty(document, 'caretPositionFromPoint');
    });

    it('ignores a move over a text input instead of throwing IndexSizeError', () => {
        // Given Chrome returns the input element itself, with a character offset into its value. The input has no children, so setStart(input, 13) throws IndexSizeError.
        const input = document.createElement('input');
        input.value = 'type:expense-report status:all';
        document.body.appendChild(input);
        mockCaretPositionFromPoint((x) => (x === 10 ? {offsetNode: textNode, offset: 2} : {offsetNode: input, offset: 13}));

        // When a drag that started on report text moves over the input
        pressOnReportText();
        moveWithButtonDown();

        // Then nothing is thrown and the selection is left to the browser
        expect(windowErrors).toEqual([]);
        expect(window.getSelection()?.anchorNode).toBeNull();
    });

    it('ignores a caret position that the browser cannot compute instead of throwing TypeError', () => {
        // Given caretPositionFromPoint throws like Chrome does for coordinates that are not finite numbers
        mockCaretPositionFromPoint((x, y) => {
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
                throw new TypeError("Failed to execute 'caretPositionFromPoint' on 'Document': The provided float value is non-finite.");
            }
            return {offsetNode: textNode, offset: 2};
        });
        pressOnReportText();

        // When a mousemove event reaches the global listener without numeric coordinates
        const moveWithoutCoordinates = new Event('mousemove', {bubbles: true});
        Object.defineProperty(moveWithoutCoordinates, 'buttons', {value: 1});
        document.dispatchEvent(moveWithoutCoordinates);

        // Then nothing is thrown, because the global listener must not send errors to Sentry from any screen
        expect(windowErrors).toEqual([]);
    });

    it('clamps a text offset that is past the end of the text', () => {
        // Given the caret API returns a text offset past the end of the 19-character message
        mockCaretPositionFromPoint(() => ({offsetNode: textNode, offset: 100}));

        // When a drag moves over the report text
        pressOnReportText();
        moveWithButtonDown();

        // Then nothing is thrown and the selection ends at the last character
        expect(windowErrors).toEqual([]);
        expect(window.getSelection()?.focusOffset).toBe(textNode.length);
    });

    it('still rescues a stuck selection over report text', () => {
        // Given the browser anchored the drag on an empty element, so the selection has no text anchor
        mockCaretPositionFromPoint((x) => ({offsetNode: textNode, offset: x === 10 ? 2 : 8}));

        // When the drag moves over report text
        pressOnReportText();
        moveWithButtonDown();

        // Then the selection is rebuilt from the press point to the pointer
        const selection = window.getSelection();
        expect(windowErrors).toEqual([]);
        expect(selection?.anchorNode).toBe(textNode);
        expect(selection?.anchorOffset).toBe(2);
        expect(selection?.focusOffset).toBe(8);
    });
});

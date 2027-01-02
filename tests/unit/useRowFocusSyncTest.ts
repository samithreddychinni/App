import {act, render, renderHook} from '@testing-library/react-native';

import useRowFocusSync from '@components/SelectionList/hooks/useRowFocusSync/index.web';

import CONST from '@src/CONST';

import React, {useRef, useState} from 'react';

/** Builds a list with a search input and two rows, and a control outside it. */
function createList() {
    const container = document.createElement('div');
    const searchInput = document.createElement('input');
    const rows = ['first', 'second'].map((key) => {
        const row = document.createElement('div');
        row.tabIndex = 0;
        row.setAttribute('data-testid', `${CONST.BASE_LIST_ITEM_TEST_ID}${key}`);
        return row;
    });
    container.append(searchInput, ...rows);
    const outsideControl = document.createElement('button');
    document.body.append(container, outsideControl);
    const [firstRow, secondRow] = rows;
    if (!firstRow || !secondRow) {
        throw new Error('Rows were not created');
    }
    return {container, searchInput, firstRow, secondRow, outsideControl};
}

/** jsdom does not track how the focus arrived, so the test says whether a row shows the keyboard focus ring. */
function setFocusVisible(element: HTMLElement, isFocusVisible: boolean) {
    const matches = element.matches.bind(element);
    jest.spyOn(element, 'matches').mockImplementation((selector) => (selector === ':focus-visible' ? isFocusVisible : matches(selector)));
}

function renderRowFocusSync(container: HTMLElement) {
    const showKeyboardHighlight = jest.fn();
    const setFocusedIndex = jest.fn();
    renderHook(() => useRowFocusSync({containerRef: {current: container}, showKeyboardHighlight, setFocusedIndex}));
    return {showKeyboardHighlight, setFocusedIndex};
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('useRowFocusSync', () => {
    it.each([
        ['shows the highlight when the keyboard moves the focus onto a row', true, 1],
        ['leaves the highlight off when a click focuses a row', false, 0],
    ])('%s', (_case, isFocusVisible, expectedCalls) => {
        // Given a list whose rows have not been reached with an arrow key
        const {container, firstRow} = createList();
        const {showKeyboardHighlight} = renderRowFocusSync(container);
        setFocusVisible(firstRow, isFocusVisible);

        // When a row takes the focus
        firstRow.focus();

        // Then only a focus from the keyboard lights the row
        expect(showKeyboardHighlight).toHaveBeenCalledTimes(expectedCalls);
    });

    it('clears the highlight when the focus leaves the list', () => {
        // Given the focus on a row
        const {container, firstRow, outsideControl} = createList();
        const {setFocusedIndex} = renderRowFocusSync(container);
        firstRow.focus();

        // When the focus moves to a control outside the list
        outsideControl.focus();

        // Then no row stays lit
        expect(setFocusedIndex).toHaveBeenCalledWith(-1);
    });

    it('keeps the highlight while the focus moves within the list', () => {
        // Given the focus on a row
        const {container, searchInput, firstRow, secondRow} = createList();
        const {setFocusedIndex} = renderRowFocusSync(container);
        firstRow.focus();

        // When the focus moves to another row and to the list's search input
        secondRow.focus();
        searchInput.focus();

        // Then the list keeps its highlight, which the arrow keys still move from the search input
        expect(setFocusedIndex).not.toHaveBeenCalled();
    });

    it('tracks focus across a compound search input and its sibling viewport', () => {
        // Given a root with separate search and viewport children, with focus on a viewport row.
        const {container, searchInput, firstRow, secondRow, outsideControl} = createList();
        const viewport = document.createElement('div');
        container.append(viewport);
        viewport.append(firstRow, secondRow);
        const {setFocusedIndex} = renderRowFocusSync(container);
        firstRow.focus();

        // When focus moves to the sibling search field and then leaves the root.
        searchInput.focus();
        expect(setFocusedIndex).not.toHaveBeenCalled();
        outsideControl.focus();

        // Then only leaving the entire compound list clears the focused row.
        expect(setFocusedIndex).toHaveBeenCalledTimes(1);
        expect(setFocusedIndex).toHaveBeenCalledWith(-1);
    });

    it('does not throw when focusout and focusin fire during rendering', () => {
        // Given a list whose focus listeners are attached
        const {container, searchInput} = createList();
        const showKeyboardHighlight = jest.fn();
        const setFocusedIndex = jest.fn();
        const caughtErrors: string[] = [];
        const onWindowError = (event: ErrorEvent) => {
            caughtErrors.push((event.error as Error | undefined)?.message ?? event.message);
        };
        window.addEventListener('error', onWindowError);
        let triggerRender!: () => void;

        function RenderPhaseFocusHarness() {
            const containerRef = useRef<HTMLDivElement | null>(container);
            const [tick, setTick] = useState(0);
            triggerRender = () => setTick((prev) => prev + 1);
            useRowFocusSync({containerRef, showKeyboardHighlight, setFocusedIndex});
            if (tick === 1) {
                searchInput.dispatchEvent(new FocusEvent('focusout', {bubbles: true, relatedTarget: searchInput}));
                searchInput.dispatchEvent(new FocusEvent('focusin', {bubbles: true}));
            }
            return null;
        }

        const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const {unmount} = render(React.createElement(RenderPhaseFocusHarness));
        try {
            // When focusout and focusin fire synchronously during React's render phase
            act(() => {
                triggerRender();
            });
            // Then no useEffectEvent render-phase error is thrown
            expect(caughtErrors).toEqual([]);
        } finally {
            unmount();
            window.removeEventListener('error', onWindowError);
            consoleErrorSpy.mockRestore();
        }
    });

    it('uses the latest callbacks after re-render and cleans up listeners on unmount', () => {
        // Given a mounted hook whose callbacks change on re-render
        const {container, firstRow, outsideControl} = createList();
        const firstSetFocusedIndex = jest.fn();
        const secondSetFocusedIndex = jest.fn();
        const showKeyboardHighlight = jest.fn();

        const {rerender, unmount} = renderHook(({setFocusedIndex}) => useRowFocusSync({containerRef: {current: container}, showKeyboardHighlight, setFocusedIndex}), {
            initialProps: {setFocusedIndex: firstSetFocusedIndex},
        });

        // When the hook re-renders with a new callback and focus leaves the list
        rerender({setFocusedIndex: secondSetFocusedIndex});
        firstRow.focus();
        outsideControl.focus();

        // Then the latest callback runs and the old one does not
        expect(firstSetFocusedIndex).not.toHaveBeenCalled();
        expect(secondSetFocusedIndex).toHaveBeenCalledWith(-1);

        // When the hook unmounts and focus leaves the list again
        secondSetFocusedIndex.mockClear();
        unmount();
        firstRow.focus();
        outsideControl.focus();

        // Then no listener remains attached
        expect(secondSetFocusedIndex).not.toHaveBeenCalled();
    });
});

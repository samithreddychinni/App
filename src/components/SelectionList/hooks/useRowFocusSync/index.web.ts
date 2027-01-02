import CONST from '@src/CONST';

import {useEffect, useRef} from 'react';

import type UseRowFocusSyncOptions from './types';

const ROW_SELECTOR = `[data-testid^="${CONST.BASE_LIST_ITEM_TEST_ID}"]`;

/**
 * Keeps the highlight with the keyboard focus. A row can take the focus from a key the list does not listen to, like
 * Enter in a pane next to it, and a list the focus has left would otherwise keep a row lit.
 */
function useRowFocusSync({containerRef, showKeyboardHighlight, setFocusedIndex}: UseRowFocusSyncOptions) {
    const callbacksRef = useRef({showKeyboardHighlight, setFocusedIndex});
    useEffect(() => {
        callbacksRef.current = {showKeyboardHighlight, setFocusedIndex};
    });

    useEffect(() => {
        const container = containerRef.current;
        if (!(container instanceof HTMLElement)) {
            return;
        }
        const onFocusIn = (event: FocusEvent) => {
            // A click focuses a row too, but only the keyboard makes it match `:focus-visible`.
            if (!(event.target instanceof HTMLElement) || !event.target.matches(ROW_SELECTOR) || !event.target.matches(':focus-visible')) {
                return;
            }
            callbacksRef.current.showKeyboardHighlight();
        };
        const onFocusOut = (event: FocusEvent) => {
            // A list driven from a search input outside it never holds the focus, so this only clears a list the focus was in.
            if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) {
                return;
            }
            callbacksRef.current.setFocusedIndex(-1);
        };
        container.addEventListener('focusin', onFocusIn);
        container.addEventListener('focusout', onFocusOut);
        return () => {
            container.removeEventListener('focusin', onFocusIn);
            container.removeEventListener('focusout', onFocusOut);
        };
    }, [containerRef]);
}

export default useRowFocusSync;

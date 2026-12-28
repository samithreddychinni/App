import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';

const TIMER_DELAY_OUTSIDE_RUN = 60 * 60 * 1000;

/**
 * Keeps the commits a page makes shortly after mounting out of a perf test that counts commits caused by writes.
 * On a slow machine they can land during the writes and get counted. Call it in `beforeEach`, before the page renders.
 */
function keepMountCommitsOutOfRun(): Promise<void> {
    // ScreenWrapper's transition fallback and the debounced search announcement both commit 1s after mount
    jest.replaceProperty<{SCREEN_TRANSITION_END_TIMEOUT: number}, 'SCREEN_TRANSITION_END_TIMEOUT'>(CONST, 'SCREEN_TRANSITION_END_TIMEOUT', TIMER_DELAY_OUTSIDE_RUN);
    jest.replaceProperty<{ACCESSIBILITY_ANNOUNCEMENT_DEBOUNCE_TIME: number}, 'ACCESSIBILITY_ANNOUNCEMENT_DEBOUNCE_TIME'>(
        CONST.TIMING,
        'ACCESSIBILITY_ANNOUNCEMENT_DEBOUNCE_TIME',
        TIMER_DELAY_OUTSIDE_RUN,
    );

    // The table turns on its sticky header two frames after mount, so run frames right away.
    // Don't use this for a page that keeps requesting frames, it would never stop.
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
        callback(0);
        return 0;
    });

    // Otherwise the first run loads the translations, and the page commits again when they arrive
    return IntlStore.load(CONST.LOCALES.EN);
}

export default keepMountCommitsOutOfRun;

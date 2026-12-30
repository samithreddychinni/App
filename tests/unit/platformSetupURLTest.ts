/** Verify the URL passed to the app at web startup, where dotlottie loads its WASM binary from, and that the service worker is registered only where it belongs. */
import {APP_UPDATE_QUERY_PARAM} from '@libs/AppUpdateURL';
import checkForUpdates from '@libs/checkForUpdates';
import {isSharedProductHost, readExperienceCookie} from '@libs/ExperienceCookie';
import navigationRef from '@libs/Navigation/navigationRef';
import Visibility from '@libs/Visibility';

import updateApp from '@userActions/AppUpdate/updateApp';
import {getAllIncludingOngoing} from '@userActions/PersistedRequests';

import CONST from '@src/CONST';
import NAVIGATORS from '@src/NAVIGATORS';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';

import {setWasmUrl} from '@lottiefiles/dotlottie-react';
import {AppRegistry} from 'react-native';
import Onyx from 'react-native-onyx';

import type platformSetupImpl from '../../src/setup/platformSetup/index';

import pkg from '../../package.json';

jest.mock('@lottiefiles/dotlottie-react', () => ({setWasmUrl: jest.fn()}));
jest.mock('@libs/CacheAPI', () => ({__esModule: true, default: {init: jest.fn()}}));
jest.mock('@libs/checkForUpdates', () => ({__esModule: true, default: jest.fn()}));
jest.mock('@libs/DateUtils', () => ({__esModule: true, default: {startCurrentDateUpdater: jest.fn()}}));
jest.mock('@libs/Visibility', () => ({__esModule: true, default: {isVisible: jest.fn()}}));
jest.mock('@userActions/AppUpdate/updateApp', () => ({__esModule: true, default: jest.fn()}));
jest.mock('@libs/canPersistRequest', () => jest.requireActual<Record<string, unknown>>('../../src/libs/canPersistRequest/index.ts'));
jest.mock('@userActions/PersistedRequests', () => ({getAllIncludingOngoing: jest.fn(() => [])}));
jest.mock('@libs/Navigation/navigationRef', () => ({__esModule: true, default: {isReady: jest.fn(() => true), getRootState: jest.fn()}}));
jest.mock('@libs/ExperienceCookie', () => ({isSharedProductHost: jest.fn(() => false), readExperienceCookie: jest.fn(() => undefined)}));

let mockIsInProduction = false;
jest.mock('@src/CONFIG', () => ({
    __esModule: true,
    default: {
        get IS_IN_PRODUCTION() {
            return mockIsInProduction;
        },
        APP_NAME: 'test-app',
    },
}));

const {default: platformSetup} = jest.requireActual<{default: typeof platformSetupImpl}>('../../src/setup/platformSetup/index.web.ts');

const root = document.createElement('div');
root.id = 'root';

beforeEach(() => {
    document.body.append(root);
});

afterEach(() => {
    root.remove();
});

describe('web startup URL', () => {
    const originalURL = window.location.href;
    const originalState: unknown = window.history.state;

    beforeEach(() => {
        jest.spyOn(AppRegistry, 'runApplication').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
        window.history.replaceState(originalState, '', originalURL);
    });

    it('removes only the upgrade marker before starting the app', () => {
        // Given an upgrade deep link whose other parameters, fragment, and history state must survive
        const state = {route: 'report'};
        window.history.replaceState(state, '', `/r/123?existing=keep&${APP_UPDATE_QUERY_PARAM}=true#details`);
        const runApplication = jest.mocked(AppRegistry.runApplication);
        runApplication.mockImplementationOnce(() => {
            expect(window.location.pathname).toBe('/r/123');
            expect(window.location.search).toBe('?existing=keep');
            expect(window.location.hash).toBe('#details');
            expect(window.history.state).toEqual(state);
        });

        // When web setup starts the app
        platformSetup();

        // Then routing sees the original app URL and future reloads use the normal offline timeout
        expect(runApplication).toHaveBeenCalledWith('test-app', {rootTag: root});
        expect(new URL(window.location.href).searchParams.has(APP_UPDATE_QUERY_PARAM)).toBe(false);
    });

    it.each([
        ['/insights', '/insights/spend'],
        [`/insights/?backTo=${encodeURIComponent('/home')}#details`, `/insights/spend?backTo=${encodeURIComponent('/home')}#details`],
        [`/insights?${APP_UPDATE_QUERY_PARAM}=true&backTo=${encodeURIComponent('/home')}`, `/insights/spend?backTo=${encodeURIComponent('/home')}`],
    ])('starts on Spend when opening %s', (path, expectedPath) => {
        // Given a direct visit to the Insights root
        const state = {route: 'insights'};
        window.history.replaceState(state, '', path);
        const runApplication = jest.mocked(AppRegistry.runApplication);
        runApplication.mockImplementationOnce(() => {
            expect(window.location.href).toBe(new URL(expectedPath, originalURL).href);
            expect(window.history.state).toEqual(state);
        });

        // When web setup starts the app
        platformSetup();

        // Then the app starts with the Spend URL already in the address bar
        expect(runApplication).toHaveBeenCalledTimes(1);
    });

    it.each(['/r/123?existing=keep#details', '/insights/compliance', '/insights/spend/details/topMerchants'])('leaves %s untouched', (path) => {
        // Given a navigation that already points to a specific page
        window.history.replaceState({route: 'app'}, '', path);
        const replaceState = jest.spyOn(window.history, 'replaceState');

        // When web setup starts the app
        platformSetup();

        // Then no unnecessary history update is made
        expect(replaceState).not.toHaveBeenCalled();
    });
});

describe('dotlottie WASM binary', () => {
    beforeEach(() => {
        jest.spyOn(AppRegistry, 'runApplication').mockImplementation(() => {});
        jest.mocked(setWasmUrl).mockClear();
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('loads from the Expensify CDN proxy before the app renders', () => {
        // Given web startup, where dotlottie would otherwise fetch its WASM binary from a third-party CDN that the Content Security Policy blocks
        const runApplication = jest.mocked(AppRegistry.runApplication);

        // When web setup starts the app
        platformSetup();

        // Then the WASM URL points at the Expensify CDN proxy before any Lottie animation can render
        expect(setWasmUrl).toHaveBeenCalledTimes(1);
        expect(setWasmUrl).toHaveBeenCalledWith(CONST.DOTLOTTIE_WASM_URL);
        expect(jest.mocked(setWasmUrl).mock.invocationCallOrder.at(0)).toBeLessThan(runApplication.mock.invocationCallOrder.at(0) ?? 0);
    });
});

describe('web version check', () => {
    /** Opens the page while the server has the given version, then runs the check that follows a visibility change */
    async function changeVisibilityWithServerVersion(serverVersion: string, isVisible: boolean) {
        Object.defineProperty(globalThis, 'fetch', {configurable: true, value: jest.fn(async () => ({json: async () => ({version: serverVersion})}))});
        jest.mocked(Visibility.isVisible).mockReturnValue(isVisible);
        const addEventListener = jest.spyOn(window, 'addEventListener').mockImplementation(() => {});
        platformSetup();
        jest.mocked(checkForUpdates).mock.calls.at(0)?.[0].init?.();
        const changeVisibility = addEventListener.mock.calls.find(([type]) => type === 'visibilitychange')?.[1];
        if (typeof changeVisibility === 'function') {
            changeVisibility(new Event('visibilitychange'));
        }
        await new Promise<void>((resolve) => {
            process.nextTick(resolve);
        });
    }

    /** Lets the time pass that a hidden page waits for the drafts to be saved */
    function waitForDrafts() {
        jest.advanceTimersByTime(CONST.TIMING.DRAFT_SAVE_DEBOUNCE_TIME);
    }

    function openScreen(name: string) {
        jest.mocked(navigationRef.getRootState).mockReturnValue({routes: [{name: NAVIGATORS.TAB_NAVIGATOR}, {name}]} as unknown as ReturnType<typeof navigationRef.getRootState>);
    }

    beforeEach(() => {
        jest.useFakeTimers({doNotFake: ['nextTick']});
        mockIsInProduction = true;
        openScreen(NAVIGATORS.TAB_NAVIGATOR);
        jest.mocked(getAllIncludingOngoing).mockReturnValue([]);
        jest.spyOn(AppRegistry, 'runApplication').mockImplementation(() => {});
        jest.mocked(checkForUpdates).mockClear();
        jest.mocked(updateApp).mockClear();
    });

    afterEach(() => {
        mockIsInProduction = false;
        jest.restoreAllMocks();
        jest.useRealTimers();
        Reflect.deleteProperty(globalThis, 'fetch');
    });

    it.each([
        ['refreshes a hidden page without asking', '0.0.0-new', false, false, 0, 1],
        ['refreshes a visible page when the user accepts', '0.0.0-new', true, true, 1, 1],
        ['keeps a visible page when the user declines', '0.0.0-new', true, false, 1, 0],
        ['does nothing when the version is the same', pkg.version, true, true, 0, 0],
    ])('%s', async (_, serverVersion, isVisible, accepts, expectedPrompts, expectedRefreshes) => {
        // Given an open page without unsaved work and the version the server has now
        const confirm = jest.spyOn(window, 'confirm').mockReturnValue(accepts);

        // When the user leaves the page or comes back to it
        await changeVisibilityWithServerVersion(serverVersion, isVisible);
        waitForDrafts();

        // Then only a new version the user did not decline is loaded, through updateApp, which skips the app saved by the service worker
        expect(confirm).toHaveBeenCalledTimes(expectedPrompts);
        expect(updateApp).toHaveBeenCalledTimes(expectedRefreshes);
    });

    it.each([
        ['leaves the page while a receipt uploads', false, true, NAVIGATORS.TAB_NAVIGATOR],
        ['leaves the page with an expense form open', false, false, NAVIGATORS.RIGHT_MODAL_NAVIGATOR],
        ['leaves the page with an unsent attachment open', false, false, SCREENS.REPORT_ADD_ATTACHMENT],
        ['comes back while a receipt uploads', true, true, NAVIGATORS.TAB_NAVIGATOR],
        ['comes back to an open expense form', true, false, NAVIGATORS.RIGHT_MODAL_NAVIGATOR],
    ])('waits with the new version when the user %s', async (_, isVisible, isUploading, screen) => {
        // Given work that exists only in this page, so a refresh would lose it
        const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
        jest.mocked(getAllIncludingOngoing).mockReturnValue(isUploading ? [{command: 'RequestMoney', data: {receipt: new File(['receipt'], 'receipt.jpg')}}] : []);
        openScreen(screen);

        // When a new version is found
        await changeVisibilityWithServerVersion('0.0.0-new', isVisible);
        waitForDrafts();

        // Then the page is neither refreshed nor asks for it, because the next check will find the new version again
        expect(confirm).not.toHaveBeenCalled();
        expect(updateApp).not.toHaveBeenCalled();
    });

    it('refreshes a hidden page while a request without a file is queued', async () => {
        // Given a queued request that is stored, so it is sent after a refresh
        jest.mocked(getAllIncludingOngoing).mockReturnValue([{command: 'AddComment', data: {reportComment: 'Hi'}}]);

        // When a new version is found after the user leaves the page
        await changeVisibilityWithServerVersion('0.0.0-new', false);
        waitForDrafts();

        // Then the page is refreshed, so a queue that is stuck can't hold the update back
        expect(updateApp).toHaveBeenCalledTimes(1);
    });

    it('waits with the new version while a message is being edited', async () => {
        // Given a message in edit mode, whose draft is dropped when its chat opens again after a refresh
        await Onyx.setCollection(ONYXKEYS.COLLECTION.REPORT_ACTIONS_DRAFTS, {[`${ONYXKEYS.COLLECTION.REPORT_ACTIONS_DRAFTS}1`]: {2: {message: 'Edited'}}});

        // When the user leaves the page and the server has a new version
        await changeVisibilityWithServerVersion('0.0.0-new', false);
        waitForDrafts();

        // Then the page stays
        expect(updateApp).not.toHaveBeenCalled();

        // When the edit is sent or cancelled and the user leaves the page again
        await Onyx.setCollection(ONYXKEYS.COLLECTION.REPORT_ACTIONS_DRAFTS, {});
        await changeVisibilityWithServerVersion('0.0.0-new', false);
        waitForDrafts();

        // Then the new version loads
        expect(updateApp).toHaveBeenCalledTimes(1);
    });

    it.each(['change', 'cancel'])('waits with the new version while a file picker is open, until its %s event', async (closingEvent) => {
        // Given an open file picker, which hides the page on a phone
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        document.body.appendChild(fileInput);
        fileInput.click();

        // When the server has a new version
        await changeVisibilityWithServerVersion('0.0.0-new', false);
        waitForDrafts();

        // Then the page stays
        expect(updateApp).not.toHaveBeenCalled();

        // When the picker closes and the user leaves the page again
        fileInput.dispatchEvent(new Event(closingEvent, {bubbles: true}));
        await changeVisibilityWithServerVersion('0.0.0-new', false);
        waitForDrafts();
        fileInput.remove();

        // Then the new version loads
        expect(updateApp).toHaveBeenCalledTimes(1);
    });

    it('refreshes a hidden page only after the last typed words of a draft are saved', async () => {
        // Given a hidden page without unsaved work and a new version
        await changeVisibilityWithServerVersion('0.0.0-new', false);

        // When less time has passed than a draft needs to be saved
        jest.advanceTimersByTime(CONST.TIMING.DRAFT_SAVE_DEBOUNCE_TIME - 1);

        // Then the page is still there, and it is refreshed once that time is over
        expect(updateApp).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(updateApp).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['comes back', () => jest.mocked(Visibility.isVisible).mockReturnValue(true)],
        ['has a file to send', () => jest.mocked(getAllIncludingOngoing).mockReturnValue([{command: 'RequestMoney', data: {receipt: new File(['receipt'], 'receipt.jpg')}}])],
    ])('does not refresh when the user %s while the page waits for the drafts', async (_, change) => {
        // Given a hidden page that is about to refresh
        await changeVisibilityWithServerVersion('0.0.0-new', false);

        // When that changes before the refresh
        change();
        waitForDrafts();

        // Then the page stays, and the next check finds the new version again
        expect(updateApp).not.toHaveBeenCalled();
    });
});

describe('service worker registration', () => {
    let register: jest.Mock;
    let deleteCache: jest.Mock;
    let openCache: jest.Mock;

    beforeEach(() => {
        mockIsInProduction = true;
        jest.spyOn(AppRegistry, 'runApplication').mockImplementation(() => {});
        register = jest.fn(async () => ({}));
        deleteCache = jest.fn(async () => true);
        openCache = jest.fn(async () => ({}));
        Object.defineProperty(navigator, 'serviceWorker', {
            configurable: true,
            value: {register},
        });
        Object.defineProperty(globalThis, 'caches', {
            configurable: true,
            value: {delete: deleteCache, open: openCache},
        });
        jest.mocked(isSharedProductHost).mockReturnValue(false);
        jest.mocked(readExperienceCookie).mockReturnValue(undefined);
    });

    afterEach(() => {
        mockIsInProduction = false;
        jest.restoreAllMocks();
        Reflect.deleteProperty(navigator, 'serviceWorker');
        Reflect.deleteProperty(globalThis, 'caches');
    });

    /** Runs web setup and the page load that registers the worker */
    async function startAppAndLoad() {
        const loadListeners: EventListener[] = [];
        jest.spyOn(window, 'addEventListener').mockImplementation((type, listener) => {
            if (type !== 'load' || typeof listener !== 'function') {
                return;
            }
            loadListeners.push(listener);
        });
        platformSetup();
        for (const listener of loadListeners) {
            listener(new Event('load'));
        }
        // Registration waits for Cache Storage first; process.nextTick is not faked, unlike timers
        for (let tick = 0; tick < 2; tick++) {
            await new Promise<void>((resolve) => {
                process.nextTick(resolve);
            });
        }
    }

    it('registers the worker on New Expensify’s own host without touching Cache Storage', async () => {
        // Given New Expensify on its own host, where saving media is never blocked
        jest.mocked(isSharedProductHost).mockReturnValue(false);

        // When the app starts
        await startAppAndLoad();

        // Then the worker is registered as before the shared host existed
        expect(register).toHaveBeenCalledTimes(1);
        expect(deleteCache).not.toHaveBeenCalled();
        expect(openCache).not.toHaveBeenCalled();
    });

    it.each([
        ['for a New Expensify user', CONST.EXPERIENCE_COOKIE.VALUES.NEW, true],
        ['for an Expensify Classic user', CONST.EXPERIENCE_COOKIE.VALUES.CLASSIC, false],
        ['without the experience cookie', undefined, false],
    ] as const)('registers the worker on the shared host %s only when it should', async (_, cookie, shouldRegister) => {
        // Given the shared host and the product the experience cookie selects
        jest.mocked(isSharedProductHost).mockReturnValue(true);
        jest.mocked(readExperienceCookie).mockReturnValue(cookie);

        // When the app starts
        await startAppAndLoad();

        // Then only New Expensify users get the worker, and saved media is unblocked first
        expect(register).toHaveBeenCalledTimes(shouldRegister ? 1 : 0);
        expect(deleteCache).toHaveBeenCalledTimes(shouldRegister ? 1 : 0);
        if (shouldRegister) {
            expect(deleteCache).toHaveBeenCalledWith('user-media-blocked');
            expect(deleteCache.mock.invocationCallOrder.at(0)).toBeLessThan(register.mock.invocationCallOrder.at(0) ?? 0);
        }
    });

    it('does not register the worker when another tab switches to Classic before the page loads', async () => {
        // Given a New Expensify user on the shared host, whose cookie another tab changed to Classic before the page finished loading
        jest.mocked(isSharedProductHost).mockReturnValue(true);
        jest.mocked(readExperienceCookie).mockReturnValue(CONST.EXPERIENCE_COOKIE.VALUES.CLASSIC);

        // When the page finishes loading
        await startAppAndLoad();

        // Then the block the other tab set stays and no worker is registered, so Classic keeps working without one
        expect(deleteCache).not.toHaveBeenCalled();
        expect(register).not.toHaveBeenCalled();
    });

    it('restores the block when another tab switches to Classic while saved media is being unblocked', async () => {
        // Given a New Expensify user on the shared host, whose cookie another tab changes to Classic after this page starts unblocking media
        jest.mocked(isSharedProductHost).mockReturnValue(true);
        jest.mocked(readExperienceCookie).mockReturnValueOnce(CONST.EXPERIENCE_COOKIE.VALUES.NEW).mockReturnValue(CONST.EXPERIENCE_COOKIE.VALUES.CLASSIC);

        // When the page finishes loading
        await startAppAndLoad();

        // Then the block removed by this page is created again and saved media deleted, and no worker is registered
        expect(deleteCache).toHaveBeenNthCalledWith(1, 'user-media-blocked');
        expect(openCache).toHaveBeenCalledWith('user-media-blocked');
        expect(deleteCache).toHaveBeenLastCalledWith('user-media');
        expect(register).not.toHaveBeenCalled();
    });

    it('registers the worker even when unblocking saved media fails', async () => {
        // Given a New Expensify user on the shared host, and Cache Storage that rejects
        jest.mocked(isSharedProductHost).mockReturnValue(true);
        jest.mocked(readExperienceCookie).mockReturnValue(CONST.EXPERIENCE_COOKIE.VALUES.NEW);
        deleteCache.mockRejectedValue(new Error('Cache Storage unavailable'));
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        // When the app starts
        await startAppAndLoad();

        // Then the worker is still registered
        expect(register).toHaveBeenCalledWith('/service-worker.js', {
            updateViaCache: 'none',
        });
        expect(warn).toHaveBeenCalledWith('[SW] failed to unblock saved media', expect.any(Error));
    });
});

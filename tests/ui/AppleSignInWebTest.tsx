/**
 * @jest-environment jsdom
 *
 * Tests the web Apple sign-in button, which can only be rendered by Apple's own SDK script.
 */
import {act, render, screen} from '@testing-library/react-native';

import OnyxListItemProvider from '@components/OnyxListItemProvider';
import AppleSignIn from '@components/SignInButtons/AppleSignIn/index.web';

import Log from '@libs/Log';

import ONYXKEYS from '@src/ONYXKEYS';

import type * as NativeNavigation from '@react-navigation/native';

import React from 'react';
import {View} from 'react-native';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@userActions/Session', () => ({
    beginAppleSignIn: jest.fn(),
}));

jest.mock('@react-navigation/native', () => ({
    ...jest.requireActual<typeof NativeNavigation>('@react-navigation/native'),
    useIsFocused: () => true,
}));

const SIGN_IN_PAGE = 'signInPage';
const logWarnSpy = jest.spyOn(Log, 'warn').mockImplementation(() => {});
const mockInit = jest.fn();

/** Renders the button next to the rest of the sign-in page, then finishes loading Apple's script. */
async function renderAndLoadScript(appleID: Window['AppleID']) {
    render(
        <OnyxListItemProvider>
            <View testID={SIGN_IN_PAGE}>
                <AppleSignIn />
            </View>
        </OnyxListItemProvider>,
    );
    await waitForBatchedUpdatesWithAct();

    window.AppleID = appleID;
    act(() => {
        document.querySelector('script[src*="appleid.auth.js"]')?.dispatchEvent(new Event('load'));
    });
    await waitForBatchedUpdatesWithAct();
}

describe('AppleSignIn (web)', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    afterEach(() => {
        delete window.AppleID;
        document.querySelector('script[src*="appleid.auth.js"]')?.remove();
        jest.clearAllMocks();
    });

    it('renders the button through the SDK once its script has loaded', async () => {
        await renderAndLoadScript({auth: {init: mockInit, signIn: jest.fn(), renderButton: jest.fn()}});

        expect(mockInit).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(screen.toJSON())).toContain('appleid-signin');
        expect(logWarnSpy).not.toHaveBeenCalled();
    });

    it.each([
        ['the response was not the SDK', undefined],
        ['the SDK failed partway', {}],
    ])('keeps the sign-in page and leaves the button out when %s', async (_, appleID) => {
        await renderAndLoadScript(appleID);

        expect(screen.getByTestId(SIGN_IN_PAGE)).toBeTruthy();
        expect(JSON.stringify(screen.toJSON())).not.toContain('appleid-signin');
        expect(logWarnSpy).toHaveBeenCalledTimes(1);
    });
});

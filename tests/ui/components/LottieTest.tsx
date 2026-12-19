/** Verify that the player's binary starts loading while an animation is still held back. */
import {render, screen} from '@testing-library/react-native';

import Lottie from '@components/Lottie';
import preloadPlayer from '@components/Lottie/preloadPlayer';
import LottieAnimations from '@components/LottieAnimations';

import CONST from '@src/CONST';

import React from 'react';

const mockLottieView = jest.fn(() => null);
jest.mock('@components/Lottie/LottieView', () => ({__esModule: true, default: () => mockLottieView()}));
jest.mock('@components/Lottie/preloadPlayer', () => ({__esModule: true, default: jest.fn()}));

describe('Lottie', () => {
    it('loads the player while the splash screen is still showing', () => {
        // Given an app whose splash screen isn't hidden yet, because no provider has reported it as hidden
        // When a page with an animation mounts behind it
        render(
            <Lottie
                source={LottieAnimations.FastMoney}
                autoPlay
            />,
        );

        // Then only the placeholder renders, but the binary is already loading, so the animation doesn't start from zero once the page shows
        expect(screen.getByTestId(CONST.LOTTIE_VIEW_TEST_ID)).toBeOnTheScreen();
        expect(mockLottieView).not.toHaveBeenCalled();
        expect(preloadPlayer).toHaveBeenCalledTimes(1);
    });
});

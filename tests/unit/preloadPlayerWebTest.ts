/** Verify that a player binary that can't be downloaded doesn't break the page. */
import preloadPlayer from '@components/Lottie/preloadPlayer/index.web';

import {DotLottie} from '@lottiefiles/dotlottie-web';

jest.mock('@lottiefiles/dotlottie-web', () => ({DotLottie: {preload: jest.fn()}}));

describe('preloadPlayer on web', () => {
    it('only logs a failed load', async () => {
        // Given a network that can't deliver the binary
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const error = new Error('offline');
        jest.spyOn(DotLottie, 'preload').mockRejectedValue(error);

        // When an animation asks for the player
        preloadPlayer();
        await Promise.resolve();

        // Then the failure is logged instead of surfacing as an unhandled rejection, because the player loads the binary again when the animation mounts
        expect(warn).toHaveBeenCalledWith('[Lottie] failed to preload the player', error);
    });
});

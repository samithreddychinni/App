import {DotLottie} from '@lottiefiles/dotlottie-web';

/** Starts loading the player's WASM binary, which no animation can draw without. Repeated calls share one load. */
function preloadPlayer() {
    DotLottie.preload().catch((error: unknown) => {
        // Soft-fail: the player loads the binary again when the animation mounts, so we only log the error to the console
        // eslint-disable-next-line no-console
        console.warn('[Lottie] failed to preload the player', error);
    });
}

export default preloadPlayer;

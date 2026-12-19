/**
 * `@lottiefiles/dotlottie-react` ships as a pure ESM package (`"type": "module"` with no CommonJS build),
 * which Jest's CommonJS runtime cannot load (it throws "Must use import to load ES Module" in CI).
 * It is only used on web to play dotLottie animations, so a lightweight mock is sufficient for the test environment.
 */

function DotLottieReact() {
    return null;
}

// eslint-disable-next-line import/prefer-default-export
export {DotLottieReact};

import CONST_RUNTIME_DEFAULTS from '@src/CONST/runtimeDefaults';

describe('runtimeConfigured', () => {
    afterEach(() => {
        jest.resetModules();
        jest.dontMock('react-native-config');
    });

    test.each(['-1', '0', '', 'not-a-number'])('falls back to default CONCIERGE accountID when env value is %p', (envValue) => {
        jest.isolateModules(() => {
            jest.doMock('react-native-config', () => ({
                __esModule: true,
                default: {
                    EXPENSIFY_ACCOUNT_ID_CONCIERGE: envValue,
                },
            }));

            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-var-requires
            const runtimeConfigured = require('@src/CONST/runtimeConfigured').default as typeof import('@src/CONST/runtimeConfigured').default;
            expect(runtimeConfigured.EXPENSIFY_ACCOUNT_IDS.CONCIERGE).toBe(CONST_RUNTIME_DEFAULTS.EXPENSIFY_ACCOUNT_IDS.CONCIERGE);
        });
    });

    test('uses valid positive integer env value when provided', () => {
        jest.isolateModules(() => {
            jest.doMock('react-native-config', () => ({
                __esModule: true,
                default: {
                    EXPENSIFY_ACCOUNT_ID_CONCIERGE: '9999999',
                },
            }));

            // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-var-requires
            const runtimeConfigured = require('@src/CONST/runtimeConfigured').default as typeof import('@src/CONST/runtimeConfigured').default;
            expect(runtimeConfigured.EXPENSIFY_ACCOUNT_IDS.CONCIERGE).toBe(9999999);
        });
    });
});

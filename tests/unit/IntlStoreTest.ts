import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';
import ONYXKEYS from '@src/ONYXKEYS';
import retryDynamicImport from '@src/utils/retryDynamicImport';

import Onyx from 'react-native-onyx';

jest.mock('@src/utils/retryDynamicImport', () => ({__esModule: true, default: jest.fn()}));

describe('IntlStore', () => {
    it('stops loading and keeps the current language when another language cannot be loaded', async () => {
        // Given an app that shows English
        jest.mocked(retryDynamicImport).mockResolvedValueOnce(undefined);
        await IntlStore.load(CONST.LOCALES.EN);

        // When the Spanish file fails to load and the page is not reloaded, for example because a receipt is uploading
        jest.mocked(retryDynamicImport).mockRejectedValueOnce(new Error('Loading chunk 123 failed.'));
        await IntlStore.load(CONST.LOCALES.ES);

        // Then the app stays in English and no longer counts as loading
        expect(IntlStore.getCurrentLocale()).toBe(CONST.LOCALES.EN);
        expect(await Onyx.get(ONYXKEYS.RAM_ONLY_ARE_TRANSLATIONS_LOADING)).toBe(false);
    });
});

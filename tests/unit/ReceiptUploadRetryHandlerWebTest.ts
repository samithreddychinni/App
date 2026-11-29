import type {ResolveReceiptFile} from '@libs/ReceiptUploadRetryHandler/types';

const LIVE_BLOB_URI = 'blob:https://new.expensify.com/live';
const REVOKED_BLOB_URI = 'blob:https://new.expensify.com/revoked';

jest.mock('@libs/ReceiptStorage', () => ({
    __esModule: true,
    default: {resolve: jest.fn((source: string) => (source === 'blob:https://new.expensify.com/live' ? source : undefined))},
}));

// Jest resolves the native files by default, so load the web resolver by its path.
const resolveReceiptFile = jest.requireActual<{default: ResolveReceiptFile}>('../../src/libs/ReceiptUploadRetryHandler/resolveReceiptFile.ts').default;

describe('resolveReceiptFile on web', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        global.fetch = originalFetch;
    });

    it('rebuilds a File from a blob URL that is still alive in this session', async () => {
        // Given a receipt blob URL this document created and has not revoked
        global.fetch = jest.fn(() => Promise.resolve({ok: true, blob: () => Promise.resolve(new Blob(['receipt'], {type: 'image/jpeg'}))} as Response));

        // When the retry resolves the receipt
        const file = await resolveReceiptFile(LIVE_BLOB_URI, 'receipt.jpg');

        // Then it gets a real File, because a plain object is not uploadable
        expect(file).toBeInstanceOf(File);
        expect(file?.name).toBe('receipt.jpg');
        expect(file?.type).toBe('image/jpeg');
        expect(file?.uri).toBe(LIVE_BLOB_URI);
    });

    it('returns nothing for a blob URL from an earlier session, so the user is told the file is gone', async () => {
        // Given a blob URL this document did not create
        global.fetch = jest.fn();

        // When the retry resolves the receipt
        const file = await resolveReceiptFile(REVOKED_BLOB_URI, 'receipt.jpg');

        // Then nothing is fetched and nothing is returned
        expect(file).toBeUndefined();
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('returns nothing when the blob can no longer be read', async () => {
        // Given a blob URL whose fetch fails
        global.fetch = jest.fn(() => Promise.reject(new Error('Failed to fetch')));

        // When the retry resolves the receipt
        const file = await resolveReceiptFile(LIVE_BLOB_URI, 'receipt.jpg');

        // Then the retry gets no file instead of an error
        expect(file).toBeUndefined();
    });
});

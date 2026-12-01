import {renderHook, waitFor} from '@testing-library/react-native';

import useOnyx from '@hooks/useOnyx';
import useOptimisticDraftTransactions from '@hooks/useOptimisticDraftTransactions';
import useTransactionDraftValues from '@hooks/useTransactionDraftValues';

import {setMoneyRequestParticipants} from '@userActions/IOU/MoneyRequest';
import {removeDraftTransaction, removeDraftTransactionsByIDs} from '@userActions/TransactionEdit';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import {validTransactionDraftIDsSelector} from '@selectors/TransactionDraft';
import Onyx from 'react-native-onyx';

import createRandomTransaction from '../../utils/collections/transaction';
import waitForBatchedUpdates from '../../utils/waitForBatchedUpdates';

describe('useTransactionDraftValues', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(() => {
        return Onyx.clear();
    });

    it('returns an empty array when there are no draft transactions', async () => {
        const {result} = renderHook(() => useTransactionDraftValues());

        await waitFor(() => {
            expect(result.current).toEqual([]);
        });
    });

    it('returns values from the draft transaction collection', async () => {
        const draft1 = createRandomTransaction(1);
        const draft2 = createRandomTransaction(2);
        draft1.transactionID = 'draft1';
        draft2.transactionID = 'draft2';

        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft1`, draft1);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft2`, draft2);

        const {result} = renderHook(() => useTransactionDraftValues());

        await waitFor(() => {
            expect(result.current).toHaveLength(2);
        });

        expect(result.current).toEqual(expect.arrayContaining([draft1, draft2]));
    });

    it('updates when a new draft transaction is added', async () => {
        const draft1 = createRandomTransaction(1);
        draft1.transactionID = 'draft1';

        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft1`, draft1);

        const {result} = renderHook(() => useTransactionDraftValues());

        await waitFor(() => {
            expect(result.current).toHaveLength(1);
        });

        const draft2 = createRandomTransaction(2);
        draft2.transactionID = 'draft2';
        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft2`, draft2);

        await waitFor(() => {
            expect(result.current).toHaveLength(2);
        });
    });

    it('updates when a draft transaction is removed', async () => {
        const draft1 = createRandomTransaction(1);
        draft1.transactionID = 'draft1';

        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft1`, draft1);

        const {result} = renderHook(() => useTransactionDraftValues());

        await waitFor(() => {
            expect(result.current).toHaveLength(1);
        });

        await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}draft1`, null);

        await waitFor(() => {
            expect(result.current).toHaveLength(0);
        });
    });

    it('ignores the Edit multiple placeholder draft', async () => {
        // Given a real draft and the Edit multiple placeholder, which lives in the same draft collection
        const draft = createRandomTransaction(1);
        draft.transactionID = 'real';
        await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}real`, draft);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}${CONST.IOU.OPTIMISTIC_BULK_EDIT_TRANSACTION_ID}`, {
            transactionID: CONST.IOU.OPTIMISTIC_BULK_EDIT_TRANSACTION_ID,
            selectedTransactionIDs: ['1', '2'],
        });

        // When the draft values are read
        const {result} = renderHook(() => useTransactionDraftValues());

        // Then only the real draft is returned, so the placeholder is never shown or submitted as an expense
        await waitFor(() => {
            expect(result.current).toEqual([draft]);
        });
    });

    describe('partial write left in a removed draft key', () => {
        async function createStubDraft() {
            const draft = createRandomTransaction(1);
            draft.transactionID = 'real';
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}real`, draft);

            // A draft that was removed, then written to again by a per-draft writer (e.g. a participant update for every receipt)
            removeDraftTransaction('removed');
            setMoneyRequestParticipants('removed', [{accountID: 1, selected: true}]);
            await waitForBatchedUpdates();
            return draft;
        }

        it('ignores a draft value that has no transactionID', async () => {
            // Given a real draft and a stub under a removed draft key, which has no transactionID of its own
            const draft = await createStubDraft();

            // When the draft values are read
            const {result} = renderHook(() => useTransactionDraftValues());

            // Then only the real draft is returned, so the stub is never shown or submitted as an expense
            await waitFor(() => {
                expect(result.current).toEqual([draft]);
            });
        });

        it('falls back to the single transaction instead of submitting the stub', async () => {
            // Given a real draft and a stub draft
            const draft = await createStubDraft();

            // When the confirmation page reads the drafts to submit
            const {result} = renderHook(() => useOptimisticDraftTransactions(draft));

            // Then only the real draft is submitted, not the stub without currency or amount
            await waitFor(() => {
                expect(result.current.at(0)).toEqual([draft]);
            });
        });

        it('removes the stub when drafts are cleaned up after a submit', async () => {
            // Given a real draft and a stub draft
            await createStubDraft();
            const {result: draftIDs} = renderHook(() => useOnyx(ONYXKEYS.COLLECTION.TRANSACTION_DRAFT, {selector: validTransactionDraftIDsSelector}));
            await waitFor(() => {
                expect(draftIDs.current[0]).toHaveLength(2);
            });

            // When the cleanup removes the draft IDs the selector collects, as the confirmation page does after a submit
            removeDraftTransactionsByIDs(draftIDs.current[0]);
            await waitForBatchedUpdates();

            // Then no draft is left, so the stub can't be submitted again with the next expense
            const {result} = renderHook(() => useTransactionDraftValues());
            await waitFor(() => {
                expect(result.current).toEqual([]);
            });
        });
    });
});

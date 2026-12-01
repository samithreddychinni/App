import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type Transaction from '@src/types/onyx/Transaction';

import useOnyx from './useOnyx';

function useTransactionDraftValues(): Array<Transaction | null | undefined> {
    const [drafts] = useOnyx(ONYXKEYS.COLLECTION.TRANSACTION_DRAFT);

    // A draft always has a transactionID. A value without one is a partial write left in a removed draft key, and the Edit multiple placeholder shares this collection; neither is an expense to submit.
    return Object.values(drafts ?? {}).filter((draft) => !!draft?.transactionID && draft.transactionID !== CONST.IOU.OPTIMISTIC_BULK_EDIT_TRANSACTION_ID);
}

export default useTransactionDraftValues;

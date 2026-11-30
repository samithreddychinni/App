import ONYXKEYS from '@src/ONYXKEYS';
import type Transaction from '@src/types/onyx/Transaction';

import type {OnyxCollection} from 'react-native-onyx';

// IDs come from the Onyx keys, not `draft.transactionID`: a late merge into a removed draft key leaves a value without a transactionID, and only its key can remove it.
const validTransactionDraftsSelector = (drafts: OnyxCollection<Transaction>): Record<string, Transaction> =>
    Object.entries(drafts ?? {}).reduce<Record<string, Transaction>>((acc, [key, draft]) => {
        if (draft) {
            acc[key.replace(ONYXKEYS.COLLECTION.TRANSACTION_DRAFT, '')] = draft;
        }
        return acc;
    }, {});

const validTransactionDraftIDsSelector = (drafts: OnyxCollection<Transaction>): string[] => Object.keys(validTransactionDraftsSelector(drafts));

export {validTransactionDraftsSelector, validTransactionDraftIDsSelector};

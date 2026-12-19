/** Checks that expense flows opened from the wallet statement page start without the draft of an earlier, abandoned flow. */
import handleWalletStatementNavigation from '@components/WalletStatementModal/walletNavigationUtils';

import Navigation from '@libs/Navigation/Navigation';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import Onyx from 'react-native-onyx';

import getOnyxValue from '../utils/getOnyxValue';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

jest.mock('@libs/Navigation/Navigation', () => ({navigate: jest.fn(), getActiveRoute: jest.fn(() => '')}));

const DRAFT_ID = CONST.IOU.OPTIMISTIC_TRANSACTION_ID;
const DRAFT_KEY = `${ONYXKEYS.COLLECTION.TRANSACTION_DRAFT}${DRAFT_ID}` as const;

describe('handleWalletStatementNavigation', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    it.each([
        [CONST.WALLET.STATEMENT_ACTIONS.SUBMIT_EXPENSE, 'create/submit/start/1/'],
        [CONST.WALLET.STATEMENT_ACTIONS.PAY_SOMEONE, 'create/pay/start/1/0'],
        [CONST.WALLET.STATEMENT_ACTIONS.SPLIT_EXPENSE, 'create/split/start/1/'],
    ])('clears the draft left by an abandoned flow when the statement opens %s', async (statementAction, expectedRoute) => {
        // Given a draft left behind by a flow the user backed out of
        await Onyx.set(DRAFT_KEY, {transactionID: DRAFT_ID, reportID: '0', amount: 4200, currency: 'USD', created: '2026-12-19', merchant: '', comment: {}, participants: []});

        // When the user starts a flow from the statement page
        handleWalletStatementNavigation(
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            CONST.WALLET.WEB_MESSAGE_TYPE.STATEMENT,
            `https://www.expensify.com/${statementAction}`,
            [DRAFT_ID],
        );
        await waitForBatchedUpdates();

        // Then the flow opens without the old draft, so the participant picker does not open before the page is mounted
        expect(Navigation.navigate).toHaveBeenCalledTimes(1);
        expect(Navigation.navigate).toHaveBeenCalledWith(expect.stringContaining(expectedRoute));
        expect(await getOnyxValue(DRAFT_KEY)).toBeUndefined();
    });
});

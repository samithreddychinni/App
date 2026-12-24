import {freezeCard, unfreezeCard} from '@libs/actions/Card';
import OnyxUpdateManager from '@libs/actions/OnyxUpdateManager';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Card} from '@src/types/onyx';

import Onyx from 'react-native-onyx';

import createMock from '../utils/createMock';
import getOnyxValue from '../utils/getOnyxValue';
import * as TestHelper from '../utils/TestHelper';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

const CARD_ID = 123;
const FUND_ID = 456;
const ADMIN_ACCOUNT_ID = 1;
const WORKSPACE_CARDS_KEY = `${ONYXKEYS.COLLECTION.WORKSPACE_CARDS_LIST}${FUND_ID}_${CONST.EXPENSIFY_CARD.BANK}` as const;

const card = createMock<Card>({
    cardID: CARD_ID,
    accountID: ADMIN_ACCOUNT_ID,
    fundID: String(FUND_ID),
    bank: CONST.EXPENSIFY_CARD.BANK,
    state: CONST.EXPENSIFY_CARD.STATE.OPEN,
    nameValuePairs: createMock<Card['nameValuePairs']>({isVirtual: true, cardTitle: 'Team travel'}),
});

OnyxUpdateManager();
describe('actions/Card freeze and unfreeze', () => {
    const mockFetch = TestHelper.setupGlobalFetchMock();

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        mockFetch.succeed();
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    it("doesn't add a partial card to the card list when an admin freezes their own card that isn't in it", async () => {
        // Given an admin whose own card is only in the workspace's cards
        await Onyx.set(WORKSPACE_CARDS_KEY, {[CARD_ID]: card});
        mockFetch.pause();

        // When they freeze it from the workspace card page
        freezeCard(FUND_ID, card, ADMIN_ACCOUNT_ID, false);
        await waitForBatchedUpdates();

        // Then the workspace card is frozen, and the card list has no entry without a bank for the Wallet to read
        expect((await getOnyxValue(WORKSPACE_CARDS_KEY))?.[CARD_ID]).toMatchObject({state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED});
        expect((await getOnyxValue(ONYXKEYS.CARD_LIST))?.[CARD_ID]).toBeUndefined();

        // And it stays that way once the server accepts the freeze
        await mockFetch.resume();
        await waitForBatchedUpdates();
        expect((await getOnyxValue(ONYXKEYS.CARD_LIST))?.[CARD_ID]).toBeUndefined();
    });

    it("doesn't add a partial card to the card list when an admin unfreezes their own card that isn't in it", async () => {
        // Given an admin whose own frozen card is only in the workspace's cards
        const frozenCard = {...card, state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED};
        await Onyx.set(WORKSPACE_CARDS_KEY, {[CARD_ID]: frozenCard});

        // When they unfreeze it from the workspace card page
        unfreezeCard(FUND_ID, frozenCard, false);
        await waitForBatchedUpdates();

        // Then the workspace card is open, and the card list still has no entry
        expect((await getOnyxValue(WORKSPACE_CARDS_KEY))?.[CARD_ID]).toMatchObject({state: CONST.EXPENSIFY_CARD.STATE.OPEN});
        expect((await getOnyxValue(ONYXKEYS.CARD_LIST))?.[CARD_ID]).toBeUndefined();
    });

    it('freezes the card in both lists when the card list has it', async () => {
        // Given a card that is in the workspace's cards and in the user's card list
        await Onyx.set(WORKSPACE_CARDS_KEY, {[CARD_ID]: card});
        await Onyx.set(ONYXKEYS.CARD_LIST, {[CARD_ID]: card});

        // When it is frozen
        freezeCard(FUND_ID, card, ADMIN_ACCOUNT_ID, true);
        await waitForBatchedUpdates();

        // Then both copies are frozen, and the Wallet's copy keeps its bank
        expect((await getOnyxValue(WORKSPACE_CARDS_KEY))?.[CARD_ID]).toMatchObject({state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED});
        expect((await getOnyxValue(ONYXKEYS.CARD_LIST))?.[CARD_ID]).toMatchObject({state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED, bank: CONST.EXPENSIFY_CARD.BANK});
    });
});

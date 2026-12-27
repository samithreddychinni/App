import {renderHook} from '@testing-library/react-native';

import {updatePersonalCardConnection} from '@libs/actions/PersonalCards';
import Navigation from '@libs/Navigation/Navigation';

import useFixPersonalCardConnection from '@pages/settings/Wallet/PersonalCards/FixPersonalCardConnectionPage/useFixPersonalCardConnection';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Card} from '@src/types/onyx';

import Onyx from 'react-native-onyx';

import createMock from '../../utils/createMock';
import waitForBatchedUpdatesWithAct from '../../utils/waitForBatchedUpdatesWithAct';

jest.mock('@hooks/useDynamicBackPath', () => ({__esModule: true, default: () => '/settings/wallet'}));
jest.mock('@libs/actions/PersonalCards', () => ({updatePersonalCardConnection: jest.fn()}));
jest.mock('@libs/Navigation/Navigation', () => ({__esModule: true, default: {goBack: jest.fn()}}));

const CARD_ID = '123';

describe('useFixPersonalCardConnection', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        await waitForBatchedUpdatesWithAct();
    });

    it('does not crash or sync for an entry with no cardID or bank', async () => {
        // Given an entry left by a partial update, so it has a state but no bank or cardID
        await Onyx.merge(ONYXKEYS.CARD_LIST, {[CARD_ID]: {state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED}});

        // When the fix connection page reads it
        const {result} = renderHook(() => useFixPersonalCardConnection(CARD_ID));
        await waitForBatchedUpdatesWithAct();

        // Then it is treated like a card that isn't in the list
        expect(result.current.card).toBeUndefined();
        expect(updatePersonalCardConnection).not.toHaveBeenCalled();
    });

    it('still syncs a full card that has nothing to fix', async () => {
        // Given a full card with a healthy connection
        const card = createMock<Card>({cardID: Number(CARD_ID), bank: CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE, state: CONST.EXPENSIFY_CARD.STATE.OPEN, lastScrapeResult: 200});
        await Onyx.merge(ONYXKEYS.CARD_LIST, {[CARD_ID]: card});

        // When the fix connection page reads it
        renderHook(() => useFixPersonalCardConnection(CARD_ID));
        await waitForBatchedUpdatesWithAct();

        // Then it syncs the card and goes back
        expect(updatePersonalCardConnection).toHaveBeenCalledWith(CARD_ID, 200);
        expect(Navigation.goBack).toHaveBeenCalledWith('/settings/wallet');
    });
});

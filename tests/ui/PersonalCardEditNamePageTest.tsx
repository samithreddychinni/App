import {render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import type {PlatformStackScreenProps} from '@libs/Navigation/PlatformStackNavigation/types';
import type {SettingsNavigatorParamList} from '@libs/Navigation/types';

import PersonalCardEditNamePage from '@pages/settings/Wallet/PersonalCardEditNamePage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';

import React from 'react';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@hooks/useAutoFocusInput', () => ({__esModule: true, default: () => ({inputCallbackRef: jest.fn()})}));
jest.mock('@hooks/useDynamicBackPath', () => ({__esModule: true, default: () => '/settings/wallet'}));
jest.mock('@hooks/useScreenWrapperTransitionStatus', () => ({__esModule: true, default: () => ({didScreenTransitionEnd: true})}));
jest.mock('@userActions/Card', () => ({updateAssignedCardName: jest.fn()}));
jest.mock('@navigation/Navigation', () => ({
    __esModule: true,
    default: {
        goBack: jest.fn(),
        getActiveRoute: jest.fn(() => ''),
        getActiveRouteWithoutParams: jest.fn(() => ''),
        isNavigationReady: jest.fn(() => Promise.resolve()),
        isTopmostRouteModalScreen: jest.fn(() => false),
    },
}));

type PageProps = PlatformStackScreenProps<SettingsNavigatorParamList, typeof SCREENS.SETTINGS.WALLET.DYNAMIC_PERSONAL_CARD_EDIT_NAME>;
const CARD_ID = '123';
const route: PageProps['route'] = {
    key: 'personal-card-edit-name',
    name: SCREENS.SETTINGS.WALLET.DYNAMIC_PERSONAL_CARD_EDIT_NAME,
    params: {cardID: CARD_ID},
};
// The page uses the Navigation singleton rather than its navigator prop.
// eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
const navigation = {} as PageProps['navigation'];

describe('PersonalCardEditNamePage', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await Onyx.clear();
        await waitForBatchedUpdatesWithAct();
    });

    it('opens for an entry with no bank instead of crashing', async () => {
        // Given an entry left by a partial update, so it has a state but no bank or cardID
        await Onyx.merge(ONYXKEYS.CARD_LIST, {[CARD_ID]: {state: CONST.EXPENSIFY_CARD.STATE.STATE_SUSPENDED}});

        // When its name page is opened
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <PersonalCardEditNamePage
                    route={route}
                    navigation={navigation}
                />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();

        // Then the page renders
        expect(screen.getByTestId('PersonalCardEditNamePage')).toBeOnTheScreen();
    });
});

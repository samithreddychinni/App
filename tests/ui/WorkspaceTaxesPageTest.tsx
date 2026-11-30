import {act, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import {ModalProvider} from '@components/Modal/Global/ModalContext';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import {CurrentReportIDContextProvider} from '@hooks/useCurrentReportID';
import * as useNetworkModule from '@hooks/useNetwork';
import * as useResponsiveLayoutModule from '@hooks/useResponsiveLayout';
import type ResponsiveLayoutResult from '@hooks/useResponsiveLayout/types';

import createPlatformStackNavigator from '@libs/Navigation/PlatformStackNavigation/createPlatformStackNavigator';

import type {WorkspaceSplitNavigatorParamList} from '@navigation/types';

import WorkspaceTaxesPage from '@pages/workspace/taxes/WorkspaceTaxesPage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';
import type {Policy} from '@src/types/onyx';

import {PortalProvider} from '@gorhom/portal';
import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import Onyx from 'react-native-onyx';

import createMock from '../utils/createMock';
import * as LHNTestUtils from '../utils/LHNTestUtils';
import * as TestHelper from '../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

TestHelper.setupGlobalFetchMock();

const DELETED_TAX_ID = 'id_DELETED';

const Stack = createPlatformStackNavigator<WorkspaceSplitNavigatorParamList>();

const renderPage = (policyID: string) =>
    render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider, CurrentReportIDContextProvider]}>
            <PortalProvider>
                <ModalProvider>
                    <NavigationContainer>
                        <Stack.Navigator initialRouteName={SCREENS.WORKSPACE.TAXES}>
                            <Stack.Screen
                                name={SCREENS.WORKSPACE.TAXES}
                                component={WorkspaceTaxesPage}
                                initialParams={{policyID}}
                            />
                        </Stack.Navigator>
                    </NavigationContainer>
                </ModalProvider>
            </PortalProvider>
        </ComposeProviders>,
    );

describe('WorkspaceTaxesPage', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await act(async () => {
            await Onyx.set(ONYXKEYS.NVP_PREFERRED_LOCALE, CONST.LOCALES.EN);
        });
        jest.spyOn(useResponsiveLayoutModule, 'default').mockReturnValue(createMock<ResponsiveLayoutResult>({isSmallScreenWidth: false, shouldUseNarrowLayout: false}));
    });

    afterEach(async () => {
        await act(async () => {
            await Onyx.clear();
        });
        jest.restoreAllMocks();
    });

    it('shows the switch of a tax rate deleted offline as off', async () => {
        // Given an admin offline, with an enabled tax rate that was deleted and is waiting to sync
        await TestHelper.signInWithTestUser();
        jest.spyOn(useNetworkModule, 'default').mockReturnValue({isOffline: true});
        const policy: Policy = {
            ...LHNTestUtils.getFakePolicy(),
            role: CONST.POLICY.ROLE.ADMIN,
            tax: {trackingEnabled: true},
            taxRates: {
                ...CONST.DEFAULT_TAX,
                taxes: {
                    [DELETED_TAX_ID]: {name: 'Deleted rate', value: '5%', isDisabled: false, pendingAction: CONST.RED_BRICK_ROAD_PENDING_ACTION.DELETE},
                },
            },
        };
        await act(async () => {
            await Onyx.set(`${ONYXKEYS.COLLECTION.POLICY}${policy.id}`, policy);
        });

        // When the Taxes page renders
        renderPage(policy.id);
        await waitForBatchedUpdatesWithAct();

        // Then the row's switch is off like a deleted category or tag, while isDisabled stays false so the rate still shows struck through in the default tax pickers (#95231)
        expect(screen.getByText('Deleted rate')).toBeOnTheScreen();
        expect(screen.getByRole(CONST.ROLE.SWITCH)).not.toBeChecked();
    });
});

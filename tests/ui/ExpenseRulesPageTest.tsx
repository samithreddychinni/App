import {act, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import createPlatformStackNavigator from '@libs/Navigation/PlatformStackNavigation/createPlatformStackNavigator';
import type {SettingsSplitNavigatorParamList} from '@libs/Navigation/types';

import ExpenseRulesPage from '@pages/settings/Rules/ExpenseRulesPage';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';
import type {ExpenseRule} from '@src/types/onyx';

import {PortalProvider} from '@gorhom/portal';
import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@hooks/useConfirmModal', () => () => ({showConfirmModal: jest.fn()}));

const Stack = createPlatformStackNavigator<SettingsSplitNavigatorParamList>();
const pendingDeletionRule: ExpenseRule = {merchantToMatch: 'Corner Cafe', category: 'Meals', pendingAction: CONST.RED_BRICK_ROAD_PENDING_ACTION.DELETE};
const activeRule: ExpenseRule = {merchantToMatch: 'Metro Transit', category: 'Travel'};

async function renderExpenseRulesPage(rules: ExpenseRule[] | null, isOffline: boolean) {
    await act(async () => {
        await Onyx.multiSet({
            [ONYXKEYS.NVP_PREFERRED_LOCALE]: CONST.LOCALES.EN,
            [ONYXKEYS.NVP_EXPENSE_RULES]: rules,
            [ONYXKEYS.NETWORK]: {shouldForceOffline: isOffline},
        });
    });
    await waitForBatchedUpdatesWithAct();

    render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
            <PortalProvider>
                <NavigationContainer>
                    <Stack.Navigator initialRouteName={SCREENS.SETTINGS.RULES.ROOT}>
                        <Stack.Screen
                            name={SCREENS.SETTINGS.RULES.ROOT}
                            component={ExpenseRulesPage}
                        />
                    </Stack.Navigator>
                </NavigationContainer>
            </PortalProvider>
        </ComposeProviders>,
    );
    await waitForBatchedUpdatesWithAct();
}

describe('ExpenseRulesPage', () => {
    beforeEach(async () => {
        await Onyx.clear();
    });

    it('does not show the empty state until the account rules have loaded', async () => {
        // Given an account whose data hasn't arrived yet, e.g. right after a copilot switched to it
        await renderExpenseRulesPage(null, false);

        // Then the page doesn't claim there are no rules or offer to add one, because the save would replace the whole list
        expect(screen.queryByText('No rules yet')).not.toBeOnTheScreen();
        expect(screen.queryByText('New rule')).not.toBeOnTheScreen();

        // When the data arrives without any rules
        await act(async () => {
            await Onyx.set(ONYXKEYS.LAST_OPEN_APP_SUCCESS_ID, 'openApp');
        });
        await waitForBatchedUpdatesWithAct();

        // Then the account is known to have no rules, so the first one can be added
        expect(screen.getByText('No rules yet')).toBeOnTheScreen();
        expect(screen.getByText('New rule')).toBeOnTheScreen();
    });

    it('shows the empty state when the only rule is pending deletion online', async () => {
        // Given the last rule is being deleted while the user is online
        // When the user opens the page before the server confirms the deletion
        await renderExpenseRulesPage([pendingDeletionRule], false);

        // Then the deleted rule no longer counts toward the list, so only the empty state offers a create action
        expect(screen.queryByText(pendingDeletionRule.merchantToMatch)).not.toBeOnTheScreen();
        expect(screen.getByText('No rules yet')).toBeOnTheScreen();
        expect(screen.getByText('New rule')).toBeOnTheScreen();
    });

    it('keeps a rule pending deletion visible and disabled offline', async () => {
        // Given the last rule was deleted offline and the request is still queued
        // When the user checks their rules before reconnecting
        await renderExpenseRulesPage([pendingDeletionRule], true);

        // Then the rule stays visible for feedback but cannot be opened
        expect(screen.getByLabelText(new RegExp(`^${pendingDeletionRule.merchantToMatch}`))).toBeDisabled();
        expect(screen.getByText('New rule')).toBeOnTheScreen();
        expect(screen.queryByText('No rules yet')).not.toBeOnTheScreen();
    });

    it('keeps the list visible when an active rule follows a rule pending deletion', async () => {
        // Given the first rule is being deleted online but another rule remains active
        // When the user checks their rules while the deletion is still pending
        await renderExpenseRulesPage([pendingDeletionRule, activeRule], false);

        // Then the active rule keeps the list and its create action available
        expect(screen.queryByText(pendingDeletionRule.merchantToMatch)).not.toBeOnTheScreen();
        expect(screen.getByText(activeRule.merchantToMatch)).toBeOnTheScreen();
        expect(screen.getByText('New rule')).toBeOnTheScreen();
        expect(screen.queryByText('No rules yet')).not.toBeOnTheScreen();
    });
});

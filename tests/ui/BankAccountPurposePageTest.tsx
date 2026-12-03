import {act, render} from '@testing-library/react-native';

import ScreenWrapper from '@components/ScreenWrapper';

import BankAccountPurposePage from '@pages/settings/Wallet/BankAccountPurposePage';
import BankAccountPurpose from '@pages/settings/Wallet/BankAccountPurposePage/substeps/BankAccountPurpose';

import type {PropsWithChildren} from 'react';

import React from 'react';

jest.mock('@components/ScreenWrapper', () => jest.fn(({children}: PropsWithChildren) => children));
jest.mock('@components/CollapsibleHeaderOnKeyboard/Group', () => jest.fn(({children}: PropsWithChildren) => children));
jest.mock('@components/CollapsibleHeaderOnKeyboard/GroupMember', () => jest.fn(() => null));
jest.mock('@pages/settings/Wallet/BankAccountPurposePage/substeps/BankAccountPurpose', () => jest.fn(() => null));
jest.mock('@pages/settings/Wallet/BankAccountPurposePage/substeps/CountrySelection', () => jest.fn(() => null));
jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (key: string) => key})));

describe('BankAccountPurposePage', () => {
    it('shows the offline indicator only on the country step', () => {
        // Given the purpose step, which shows its own full page offline view
        render(<BankAccountPurposePage />);
        expect(jest.mocked(ScreenWrapper).mock.lastCall?.[0].shouldShowOfflineIndicator).toBe(false);

        // When the user moves on to the country step, which no longer has a full page offline view
        act(() => {
            jest.mocked(BankAccountPurpose).mock.lastCall?.[0].showCountrySelectionStep();
        });

        // Then the indicator explains why the next button is disabled offline
        expect(jest.mocked(ScreenWrapper).mock.lastCall?.[0].shouldShowOfflineIndicator).toBe(true);
    });
});

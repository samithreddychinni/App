import CollapsibleHeaderOnKeyboardGroup from '@components/CollapsibleHeaderOnKeyboard/Group';
import CollapsibleHeaderOnKeyboardGroupMember from '@components/CollapsibleHeaderOnKeyboard/GroupMember';
import HeaderWithBackButton from '@components/HeaderWithBackButton';
import ScreenWrapper from '@components/ScreenWrapper';

import useLocalize from '@hooks/useLocalize';

import Navigation from '@navigation/Navigation';

import React, {useState} from 'react';

import BankAccountPurpose from './substeps/BankAccountPurpose';
import CountrySelection from './substeps/CountrySelection';

function BankAccountPurposePage() {
    const {translate} = useLocalize();
    const [showCountrySelection, setShowCountrySelection] = useState(false);

    const showCountrySelectionStep = () => {
        setShowCountrySelection(true);
    };

    const handleBackButtonPress = () => {
        if (showCountrySelection) {
            setShowCountrySelection(false);
        } else {
            Navigation.goBack();
        }
    };

    return (
        <ScreenWrapper
            shouldEnablePickerAvoiding={false}
            // The purpose step shows a full page offline view, so only the country step needs the indicator
            shouldShowOfflineIndicator={showCountrySelection}
            testID={BankAccountPurposePage.displayName}
        >
            <CollapsibleHeaderOnKeyboardGroup>
                <CollapsibleHeaderOnKeyboardGroupMember>
                    <HeaderWithBackButton
                        title={translate('bankAccount.addBankAccount')}
                        onBackButtonPress={handleBackButtonPress}
                        shouldDisplayHelpButton={false}
                    />
                </CollapsibleHeaderOnKeyboardGroupMember>
                {showCountrySelection ? <CountrySelection /> : <BankAccountPurpose showCountrySelectionStep={showCountrySelectionStep} />}
            </CollapsibleHeaderOnKeyboardGroup>
        </ScreenWrapper>
    );
}

BankAccountPurposePage.displayName = 'BankAccountPurposePage';

export default BankAccountPurposePage;

import {generateReportID} from '@libs/ReportUtils';

import {startMoneyRequest} from '@userActions/IOU/MoneyRequest';
import type {IntroSelected} from '@userActions/Report';
import {navigateToConciergeChat} from '@userActions/Report';

import CONST from '@src/CONST';
import type {PersonalDetailsList} from '@src/types/onyx';

import type {OnyxEntry} from 'react-native-onyx';

/**
 * Handles navigation for wallet statement actions
 */
function handleWalletStatementNavigation(
    conciergeReportID: string | undefined,
    introSelected: OnyxEntry<IntroSelected>,
    currentUserAccountID: number | undefined,
    isSelfTourViewed: boolean | undefined,
    hasCompletedGuidedSetupFlow: boolean | undefined,
    conciergePersonalDetails: OnyxEntry<PersonalDetailsList>,
    delegateAccountID: number | undefined,
    type?: string,
    url?: string,
    draftTransactionIDs?: string[],
): void {
    if (!type || (type !== CONST.WALLET.WEB_MESSAGE_TYPE.STATEMENT && type !== CONST.WALLET.WEB_MESSAGE_TYPE.CONCIERGE)) {
        return;
    }

    if (type === CONST.WALLET.WEB_MESSAGE_TYPE.CONCIERGE) {
        navigateToConciergeChat({
            conciergeReportID,
            introSelected,
            currentUserAccountID: currentUserAccountID ?? CONST.DEFAULT_NUMBER_ID,
            isSelfTourViewed,
            hasCompletedGuidedSetupFlow,
            conciergePersonalDetails,
            delegateAccountID,
        });
        return;
    }

    if (type === CONST.WALLET.WEB_MESSAGE_TYPE.STATEMENT && url) {
        if (url.includes(CONST.WALLET.STATEMENT_ACTIONS.SUBMIT_EXPENSE)) {
            startMoneyRequest(CONST.IOU.TYPE.SUBMIT, generateReportID(), draftTransactionIDs);
        } else if (url.includes(CONST.WALLET.STATEMENT_ACTIONS.PAY_SOMEONE)) {
            startMoneyRequest(CONST.IOU.TYPE.PAY, String(CONST.DEFAULT_NUMBER_ID), draftTransactionIDs);
        } else if (url.includes(CONST.WALLET.STATEMENT_ACTIONS.SPLIT_EXPENSE)) {
            startMoneyRequest(CONST.IOU.TYPE.SPLIT, generateReportID(), draftTransactionIDs);
        }
    }
}

export default handleWalletStatementNavigation;

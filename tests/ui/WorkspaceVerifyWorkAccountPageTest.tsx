import {act, render, waitFor} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {CurrentUserPersonalDetailsProvider} from '@components/CurrentUserPersonalDetailsProvider';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import type {ValidateCodeActionContentProps} from '@components/ValidateCodeActionModal/type';
import ValidateCodeActionContent from '@components/ValidateCodeActionModal/ValidateCodeActionContent';

import {getCardFeedWithDomainID} from '@libs/CardUtils';

import Navigation from '@navigation/Navigation';
import type {PlatformStackScreenProps} from '@navigation/PlatformStackNavigation/types';
import type {SettingsNavigatorParamList} from '@navigation/types';

import WorkspaceVerifyWorkAccountPage from '@pages/workspace/companyCards/WorkspaceVerifyWorkAccountPage';

import {updateSelectedFeed} from '@userActions/Card';
import {linkCardFeedToPolicy} from '@userActions/CompanyCards';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';
import type {CompanyCardFeedWithDomainID, CompanyCardFeedWithNumber} from '@src/types/onyx/CardFeeds';

import type {PropsWithChildren} from 'react';

import React from 'react';
import Onyx from 'react-native-onyx';

import * as TestHelper from '../utils/TestHelper';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

TestHelper.setupApp();

jest.mock('@components/ValidateCodeActionModal/ValidateCodeActionContent', () => jest.fn(() => null));
jest.mock('@pages/workspace/AccessOrNotFoundWrapper', () => jest.fn(({children}: PropsWithChildren) => children));
jest.mock('@navigation/Navigation', () => ({
    __esModule: true,
    default: {closeRHPFlow: jest.fn(), goBack: jest.fn()},
}));
jest.mock('@userActions/Card', () => ({updateSelectedFeed: jest.fn()}));
jest.mock('@userActions/CompanyCards', () => ({linkCardFeedToPolicy: jest.fn()}));
jest.mock('@userActions/Policy/Policy', () => ({
    clearGetAccessiblePoliciesErrors: jest.fn(),
    validateUserAndGetAccessiblePolicies: jest.fn(),
}));
jest.mock('@userActions/User', () => ({resendValidateCode: jest.fn()}));

const POLICY_ID = 'POLICY_123';
const DOMAIN_ID = 123456;
const ADMIN_ACCOUNT_ID = 999;
const WORK_EMAIL = 'admin@acme.corp';

type WorkspaceVerifyWorkAccountPageRoute = PlatformStackScreenProps<SettingsNavigatorParamList, typeof SCREENS.WORKSPACE.COMPANY_CARD_VERIFY_WORK_EMAIL>['route'];

const mockLinkCardFeedToPolicy = jest.mocked(linkCardFeedToPolicy);
const mockUpdateSelectedFeed = jest.mocked(updateSelectedFeed);
const mockCloseRHPFlow = jest.mocked(Navigation.closeRHPFlow);
const mockValidateCodeActionContent = jest.mocked(ValidateCodeActionContent);

function renderVerifyWorkAccountPage(feed: string) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- route stub matches the screen params read by WorkspaceVerifyWorkAccountPage
    const route = {
        key: 'workspace-verify-work-account',
        name: SCREENS.WORKSPACE.COMPANY_CARD_VERIFY_WORK_EMAIL,
        params: {policyID: POLICY_ID, feed: feed as CompanyCardFeedWithDomainID},
    } as WorkspaceVerifyWorkAccountPageRoute;

    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- navigation prop is unused by WorkspaceVerifyWorkAccountPage
    const navigation = {} as PlatformStackScreenProps<SettingsNavigatorParamList, typeof SCREENS.WORKSPACE.COMPANY_CARD_VERIFY_WORK_EMAIL>['navigation'];

    return render(
        <ComposeProviders components={[OnyxListItemProvider, CurrentUserPersonalDetailsProvider, LocaleContextProvider]}>
            <WorkspaceVerifyWorkAccountPage
                route={route}
                navigation={navigation}
            />
        </ComposeProviders>,
    );
}

async function seedUnvalidatedUser(email = WORK_EMAIL) {
    await Onyx.merge(ONYXKEYS.SESSION, {accountID: ADMIN_ACCOUNT_ID, email});
    await Onyx.merge(ONYXKEYS.ACCOUNT, {primaryLogin: email});
    await Onyx.merge(ONYXKEYS.PERSONAL_DETAILS_LIST, {
        [ADMIN_ACCOUNT_ID]: {accountID: ADMIN_ACCOUNT_ID, login: email},
    });
    await Onyx.merge(ONYXKEYS.LOGINS, {
        [`${CONST.PARTNER_ID.EXPENSIFY}_${email.toLowerCase()}`]: {
            partnerID: CONST.PARTNER_ID.EXPENSIFY,
            partnerUserID: email.toLowerCase(),
            validatedDate: '',
        },
    });
}

async function validateWorkEmail(email = WORK_EMAIL) {
    await act(async () => {
        await Onyx.merge(ONYXKEYS.LOGINS, {
            [`${CONST.PARTNER_ID.EXPENSIFY}_${email.toLowerCase()}`]: {
                partnerID: CONST.PARTNER_ID.EXPENSIFY,
                partnerUserID: email.toLowerCase(),
                validatedDate: '2026-01-01 00:00:00',
            },
        });
        await waitForBatchedUpdates();
    });
}

async function seedFeed(feedName: CompanyCardFeedWithNumber, country: string) {
    await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${DOMAIN_ID}`, {
        settings: {companyCards: {[feedName]: {preferredPolicy: '', country}}},
    });
    await waitForBatchedUpdates();
}

describe('WorkspaceVerifyWorkAccountPage', () => {
    beforeEach(async () => {
        jest.clearAllMocks();
        mockLinkCardFeedToPolicy.mockResolvedValue({jsonCode: CONST.JSON_CODE.SUCCESS});
        await Onyx.clear();
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${POLICY_ID}`, {
            id: POLICY_ID,
            name: 'Target Workspace',
            type: CONST.POLICY.TYPE.CORPORATE,
            policyAccountID: CONST.DEFAULT_NUMBER_ID,
            areCompanyCardsEnabled: true,
            role: CONST.POLICY.ROLE.ADMIN,
        });
        await seedUnvalidatedUser();
        await waitForBatchedUpdates();
    });

    it('links an unlinked domain feed after the work email is validated', async () => {
        // Given an unlinked domain feed stored with no linkedPolicyIDs or preferredPolicy and an unvalidated work email
        const chaseFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE;
        await seedFeed(chaseFeed, CONST.COUNTRY.GB);

        renderVerifyWorkAccountPage(`${DOMAIN_ID}_${chaseFeed}`);
        await waitForBatchedUpdatesWithAct();
        expect(mockLinkCardFeedToPolicy).not.toHaveBeenCalled();

        // When the work email verification finishes
        await validateWorkEmail();

        // Then the unlinked domain feed is linked with its domain country, selected, and the RHP closes
        await waitFor(() => {
            expect(mockLinkCardFeedToPolicy).toHaveBeenCalledWith(DOMAIN_ID, POLICY_ID, CONST.COMPANY_CARD.LINK_FEED_TYPE.COMPANY_CARD, CONST.COUNTRY.GB, chaseFeed);
            expect(mockUpdateSelectedFeed).toHaveBeenCalledWith(getCardFeedWithDomainID(chaseFeed, DOMAIN_ID), POLICY_ID);
            expect(mockCloseRHPFlow).toHaveBeenCalledTimes(1);
        });
    });

    it('keeps underscores in feed names such as plaid.ins_129663', async () => {
        // Given a Plaid feed whose name contains an underscore
        const plaidFeed = 'plaid.ins_129663' as CompanyCardFeedWithNumber;
        await seedFeed(plaidFeed, CONST.COUNTRY.US);
        renderVerifyWorkAccountPage(`${DOMAIN_ID}_${plaidFeed}`);
        await waitForBatchedUpdatesWithAct();

        // When the work email verification finishes
        await validateWorkEmail();

        // Then the full feed name is linked
        await waitFor(() => {
            expect(mockLinkCardFeedToPolicy).toHaveBeenCalledWith(DOMAIN_ID, POLICY_ID, CONST.COMPANY_CARD.LINK_FEED_TYPE.COMPANY_CARD, CONST.COUNTRY.US, plaidFeed);
            expect(mockUpdateSelectedFeed).toHaveBeenCalledWith(getCardFeedWithDomainID(plaidFeed, DOMAIN_ID), POLICY_ID);
        });
    });

    it.each(['vcf', `abc_${CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE}`, `${DOMAIN_ID}_`, `${DOMAIN_ID}_unknown`])('does not link a malformed or unknown feed (%s)', async (badFeed) => {
        // Given a domain with one feed and a route value that does not point to it
        await seedFeed(CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE, CONST.COUNTRY.US);
        renderVerifyWorkAccountPage(badFeed);
        await waitForBatchedUpdatesWithAct();

        // When the work email verification finishes
        await validateWorkEmail();

        // Then nothing is linked
        expect(mockLinkCardFeedToPolicy).not.toHaveBeenCalled();
        expect(mockCloseRHPFlow).not.toHaveBeenCalled();
    });

    it('sends the link request once even if the domain settings update during the request', async () => {
        // Given a validated work email, a feed that has not loaded yet, and a link request that stays pending
        const chaseFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE;
        let resolveLink: (value: unknown) => void = () => {};
        mockLinkCardFeedToPolicy.mockReturnValue(
            new Promise((resolve) => {
                resolveLink = resolve;
            }),
        );
        await validateWorkEmail();
        renderVerifyWorkAccountPage(`${DOMAIN_ID}_${chaseFeed}`);
        await waitForBatchedUpdatesWithAct();
        expect(mockLinkCardFeedToPolicy).not.toHaveBeenCalled();

        // When the feed loads and then changes while the request is in flight
        await act(async () => {
            await seedFeed(chaseFeed, CONST.COUNTRY.GB);
        });
        await act(async () => {
            await seedFeed(chaseFeed, CONST.COUNTRY.CA);
        });
        await act(async () => {
            resolveLink({jsonCode: CONST.JSON_CODE.SUCCESS});
            await waitForBatchedUpdates();
        });

        // Then it was linked once, with the loaded country, and the flow still finishes
        expect(mockLinkCardFeedToPolicy).toHaveBeenCalledTimes(1);
        expect(mockLinkCardFeedToPolicy).toHaveBeenCalledWith(DOMAIN_ID, POLICY_ID, CONST.COMPANY_CARD.LINK_FEED_TYPE.COMPANY_CARD, CONST.COUNTRY.GB, chaseFeed);
        expect(mockCloseRHPFlow).toHaveBeenCalledTimes(1);
    });

    it('does not close the RHP if the user left before the link finished', async () => {
        // Given a link request that is still pending
        let resolveLink: (value: unknown) => void = () => {};
        mockLinkCardFeedToPolicy.mockReturnValue(
            new Promise((resolve) => {
                resolveLink = resolve;
            }),
        );
        await seedFeed(CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE, CONST.COUNTRY.GB);
        const {unmount} = renderVerifyWorkAccountPage(`${DOMAIN_ID}_${CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE}`);
        await waitForBatchedUpdatesWithAct();
        await validateWorkEmail();

        // When the page is closed and the request then succeeds
        unmount();
        await act(async () => {
            resolveLink({jsonCode: CONST.JSON_CODE.SUCCESS});
            await waitForBatchedUpdates();
        });

        // Then the linked feed is still selected but nothing else is closed
        expect(mockUpdateSelectedFeed).toHaveBeenCalledTimes(1);
        expect(mockCloseRHPFlow).not.toHaveBeenCalled();
    });

    it('retries the link once when a code is submitted again after a failure', async () => {
        // Given a verified email whose first link request failed
        const chaseFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE;
        mockLinkCardFeedToPolicy.mockRejectedValueOnce('common.genericErrorMessage');
        await seedFeed(chaseFeed, CONST.COUNTRY.GB);
        renderVerifyWorkAccountPage(`${DOMAIN_ID}_${chaseFeed}`);
        await waitForBatchedUpdatesWithAct();
        await validateWorkEmail();
        await waitFor(() => expect(mockValidateCodeActionContent.mock.lastCall?.[0].validateError).toBeDefined());

        // When the feed updates, which must not retry on its own
        await act(async () => {
            await seedFeed(chaseFeed, CONST.COUNTRY.CA);
        });
        expect(mockLinkCardFeedToPolicy).toHaveBeenCalledTimes(1);

        // When the user types, which clears the error, and submits a code again
        act(() => {
            mockValidateCodeActionContent.mock.lastCall?.[0].clearError();
        });
        await act(async () => {
            mockValidateCodeActionContent.mock.lastCall?.[0].handleSubmitForm('123456');
            await waitForBatchedUpdates();
        });

        // Then the link is sent exactly once more and the flow finishes
        expect(mockLinkCardFeedToPolicy).toHaveBeenCalledTimes(2);
        expect(mockCloseRHPFlow).toHaveBeenCalledTimes(1);
    });

    it('surfaces and clears an error when linking fails after verification', async () => {
        // Given an unlinked feed whose link request rejects
        mockLinkCardFeedToPolicy.mockRejectedValue('common.genericErrorMessage');
        await seedFeed(CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE, CONST.COUNTRY.GB);

        renderVerifyWorkAccountPage(`${DOMAIN_ID}_${CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE}`);
        await waitForBatchedUpdatesWithAct();

        // When work email validation completes and linking fails
        await validateWorkEmail();

        // Then validateError is passed to ValidateCodeActionContent and can be dismissed
        await waitFor(() => {
            const lastProps = mockValidateCodeActionContent.mock.lastCall?.[0] as ValidateCodeActionContentProps | undefined;
            expect(lastProps?.validateError).toBeDefined();
            expect(lastProps?.isLoading).toBeFalsy();
        });
        expect(mockUpdateSelectedFeed).not.toHaveBeenCalled();
        expect(mockCloseRHPFlow).not.toHaveBeenCalled();

        const errorProps = mockValidateCodeActionContent.mock.lastCall?.[0] as ValidateCodeActionContentProps | undefined;
        act(() => {
            errorProps?.clearError();
        });

        await waitFor(() => {
            const clearedProps = mockValidateCodeActionContent.mock.lastCall?.[0] as ValidateCodeActionContentProps | undefined;
            expect(clearedProps?.validateError).toBeUndefined();
        });
    });
});

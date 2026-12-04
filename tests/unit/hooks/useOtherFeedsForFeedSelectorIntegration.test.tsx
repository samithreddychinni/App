/* eslint-disable @typescript-eslint/naming-convention */
import {renderHook, waitFor} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {CurrentUserPersonalDetailsProvider} from '@components/CurrentUserPersonalDetailsProvider';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import useCompanyCards from '@hooks/useCompanyCards';
import useOtherFeedsForFeedSelector from '@hooks/useOtherFeedsForFeedSelector';

import {getCardFeedWithDomainID} from '@libs/CardUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import React from 'react';
import Onyx from 'react-native-onyx';

import * as TestHelper from '../../utils/TestHelper';
import waitForBatchedUpdates from '../../utils/waitForBatchedUpdates';

TestHelper.setupApp();

const policyID = 'TEST_POLICY_123';
const domainID = 12345678;
const adminAccountID = 999;
const linkedFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.AMEX_DIRECT;
const unlinkedSiblingFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE;

function wrapper({children}: {children: React.ReactNode}) {
    return <ComposeProviders components={[OnyxListItemProvider, CurrentUserPersonalDetailsProvider, LocaleContextProvider]}>{children}</ComposeProviders>;
}

describe('useOtherFeedsForFeedSelector integration with useCardFeeds', () => {
    beforeEach(async () => {
        await Onyx.clear();
        await Onyx.merge(ONYXKEYS.SESSION, {accountID: adminAccountID, email: 'admin@acme.corp'});
        await Onyx.merge(ONYXKEYS.PERSONAL_DETAILS_LIST, {
            [adminAccountID]: {accountID: adminAccountID, login: 'admin@acme.corp'},
        });
        await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {
            id: policyID,
            name: 'Test Workspace',
            policyAccountID: CONST.DEFAULT_NUMBER_ID,
            role: CONST.POLICY.ROLE.ADMIN,
        });
        await Onyx.merge(`${ONYXKEYS.COLLECTION.DOMAIN}${domainID}`, {
            accountID: domainID,
            email: 'admin@acme.corp',
            [`${CONST.DOMAIN.EXPENSIFY_ADMIN_ACCESS_PREFIX}${adminAccountID}`]: adminAccountID,
        });
        await waitForBatchedUpdates();
    });

    it('keeps an unlinked domain sibling out of companyCardFeeds and lists it under From other workspaces until linked', async () => {
        const linkedFeedKey = getCardFeedWithDomainID(linkedFeed, domainID);
        const unlinkedFeedKey = getCardFeedWithDomainID(unlinkedSiblingFeed, domainID);

        await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
            settings: {
                companyCards: {
                    [linkedFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID], liabilityType: 'corporate'},
                    [unlinkedSiblingFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                },
                oAuthAccountDetails: {
                    [linkedFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    [unlinkedSiblingFeed]: {credentials: 'yyyy', expiration: 9999999999, accountList: ['Card 2']},
                },
            },
        });
        await waitForBatchedUpdates();

        const {result} = renderHook(
            () => ({
                companyCards: useCompanyCards({policyID}),
                otherFeeds: useOtherFeedsForFeedSelector(policyID),
            }),
            {wrapper},
        );
        await waitForBatchedUpdates();

        await waitFor(() => {
            expect(result.current.companyCards.companyCardFeeds).toHaveProperty([linkedFeedKey]);
            expect(result.current.companyCards.companyCardFeeds).not.toHaveProperty([unlinkedFeedKey]);
            expect(result.current.otherFeeds.map((item) => item.value)).toEqual([`${domainID}_${unlinkedSiblingFeed}`]);
        });

        await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
            settings: {
                companyCards: {
                    [unlinkedSiblingFeed]: {linkedPolicyIDs: [policyID]},
                },
            },
        });
        await waitForBatchedUpdates();

        await waitFor(() => {
            expect(result.current.companyCards.companyCardFeeds).toHaveProperty([linkedFeedKey]);
            expect(result.current.companyCards.companyCardFeeds).toHaveProperty([unlinkedFeedKey]);
            expect(result.current.otherFeeds).toEqual([]);
        });
    });

    it('surfaces an unlinked domain CSV feed with 0 assigned cards under From other workspaces until linked', async () => {
        // Given a domain admin whose workspace has policyAccountID 0 and an unlinked domain CSV feed with 0 assigned cards
        const csvFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CSV;
        const csvFeedKey = getCardFeedWithDomainID(csvFeed, domainID);

        await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
            settings: {
                companyCards: {
                    [csvFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                },
            },
        });
        await waitForBatchedUpdates();

        // When companyCardFeeds and otherFeeds are read together
        const {result} = renderHook(
            () => ({
                companyCards: useCompanyCards({policyID}),
                otherFeeds: useOtherFeedsForFeedSelector(policyID),
            }),
            {wrapper},
        );
        await waitForBatchedUpdates();

        // Then the unlinked CSV feed stays out of companyCardFeeds and appears under From other workspaces
        await waitFor(() => {
            expect(result.current.companyCards.companyCardFeeds).not.toHaveProperty([csvFeedKey]);
            expect(result.current.otherFeeds.map((item) => item.value)).toEqual([`${domainID}_${csvFeed}`]);
        });

        // When the admin links the CSV feed to the workspace
        await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
            settings: {
                companyCards: {
                    [csvFeed]: {linkedPolicyIDs: [policyID]},
                },
            },
        });
        await waitForBatchedUpdates();

        // Then it moves into companyCardFeeds and leaves From other workspaces
        await waitFor(() => {
            expect(result.current.companyCards.companyCardFeeds).toHaveProperty([csvFeedKey]);
            expect(result.current.otherFeeds).toEqual([]);
        });
    });
});

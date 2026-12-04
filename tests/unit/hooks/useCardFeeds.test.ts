/* eslint-disable @typescript-eslint/naming-convention */
import {renderHook, waitFor} from '@testing-library/react-native';

import useCardFeeds from '@hooks/useCardFeeds';

import {getCardFeedWithDomainID} from '@libs/CardUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import Onyx from 'react-native-onyx';

import waitForBatchedUpdates from '../../utils/waitForBatchedUpdates';

const policyID = 'TEST_POLICY_123';
const domainID = 12345678;
const secondDomainID = 87654321;

// Real feed names that are already in the spell-check dictionary
const oldStyleFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.AMEX_FILE_DOWNLOAD;
const oauthFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.AMEX_DIRECT;
const secondOauthFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CHASE;
const csvFeed = CONST.COMPANY_CARD.FEED_BANK_NAME.CSV;

describe('useCardFeeds', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    describe('domain-based card accounts without a workspace account', () => {
        it('excludes unlinked sibling feeds on a domain even when another feed has preferredPolicy matching the policy', async () => {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        // Old-style feed linking the domain to this policy — no cards, filtered by the gray zone rule
                        [oldStyleFeed]: {preferredPolicy: policyID, liabilityType: 'corporate'},
                        // Unlinked OAuth sibling on the same domain — must not be returned as a workspace feed
                        [oauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.WORKSPACE_CARDS_LIST}${domainID}_${oauthFeed}`, {
                '123': {cardID: 123, cardName: 'Card 1'},
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            const [workspaceFeeds] = result.current;
            const feedKeys = Object.keys(workspaceFeeds ?? {});
            expect(feedKeys.some((key) => key.includes(oauthFeed))).toBe(false);
        });

        it('includes only the linked domain feed and excludes unlinked siblings on the same domain', async () => {
            const linkedFeedKey = getCardFeedWithDomainID(oauthFeed, domainID);
            const unlinkedSiblingKey = getCardFeedWithDomainID(secondOauthFeed, domainID);

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID.toLowerCase()], liabilityType: 'corporate'},
                        [secondOauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                        [secondOauthFeed]: {credentials: 'yyyy', expiration: 9999999999, accountList: ['Card 2']},
                    },
                },
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            expect(result.current[0]).toHaveProperty([linkedFeedKey]);
            expect(result.current[0]).not.toHaveProperty([unlinkedSiblingKey]);
        });

        it('includes only linked feeds and excludes unlinked siblings across multiple domains', async () => {
            const linkedDomainOneKey = getCardFeedWithDomainID(oauthFeed, domainID);
            const unlinkedDomainOneKey = getCardFeedWithDomainID(secondOauthFeed, domainID);
            const linkedDomainTwoKey = getCardFeedWithDomainID(oauthFeed, secondDomainID);
            const unlinkedDomainTwoKey = getCardFeedWithDomainID(secondOauthFeed, secondDomainID);

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID], liabilityType: 'corporate'},
                        [secondOauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                        [secondOauthFeed]: {credentials: 'yyyy', expiration: 9999999999, accountList: ['Card 2']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${secondDomainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID], liabilityType: 'corporate'},
                        [secondOauthFeed]: {preferredPolicy: '', linkedPolicyIDs: ['OTHER_POLICY'], liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'zzzz', expiration: 9999999999, accountList: ['Card 3']},
                        [secondOauthFeed]: {credentials: 'wwww', expiration: 9999999999, accountList: ['Card 4']},
                    },
                },
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            expect(result.current[0]).toHaveProperty([linkedDomainOneKey]);
            expect(result.current[0]).toHaveProperty([linkedDomainTwoKey]);
            expect(result.current[0]).not.toHaveProperty([unlinkedDomainOneKey]);
            expect(result.current[0]).not.toHaveProperty([unlinkedDomainTwoKey]);
        });

        it('excludes an unlinked CSV sibling feed on the same domain when workspaceAccountID is 0', async () => {
            const linkedFeedKey = getCardFeedWithDomainID(oauthFeed, domainID);
            const unlinkedCsvKey = getCardFeedWithDomainID(csvFeed, domainID);

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID], liabilityType: 'corporate'},
                        [csvFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            expect(result.current[0]).toHaveProperty([linkedFeedKey]);
            expect(result.current[0]).not.toHaveProperty([unlinkedCsvKey]);
        });

        it('returns no feeds when workspaceAccountID is 0 and no domain has a feed linked to the policy', async () => {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.WORKSPACE_CARDS_LIST}${domainID}_${oauthFeed}`, {
                '123': {cardID: 123, cardName: 'Card 1'},
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => {
                const [workspaceFeeds] = result.current;
                expect(Object.keys(workspaceFeeds ?? {}).length).toBe(0);
            });
        });

        it('does not use the fallback when workspaceAccountID is non-zero', async () => {
            const policyAccountID = 99999999;
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.WORKSPACE_CARDS_LIST}${domainID}_${oauthFeed}`, {
                '123': {cardID: 123, cardName: 'Card 1'},
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => {
                const [workspaceFeeds] = result.current;
                const feedKeys = Object.keys(workspaceFeeds ?? {});
                expect(feedKeys.some((key) => key.includes(oauthFeed))).toBe(false);
            });
        });

        it('keeps workspace-owned feeds when workspaceAccountID is non-zero while excluding unlinked domain siblings', async () => {
            const policyAccountID = 99999999;
            const workspaceOwnedKey = getCardFeedWithDomainID(oauthFeed, policyAccountID);
            const linkedDomainKey = getCardFeedWithDomainID(oauthFeed, domainID);
            const unlinkedDomainKey = getCardFeedWithDomainID(secondOauthFeed, domainID);

            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${policyAccountID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {preferredPolicy: '', linkedPolicyIDs: [policyID], liabilityType: 'corporate'},
                        [secondOauthFeed]: {preferredPolicy: '', liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'yyyy', expiration: 9999999999, accountList: ['Card 2']},
                        [secondOauthFeed]: {credentials: 'zzzz', expiration: 9999999999, accountList: ['Card 3']},
                    },
                },
            });
            await waitForBatchedUpdates();

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            expect(result.current[0]).toHaveProperty([workspaceOwnedKey]);
            expect(result.current[0]).toHaveProperty([linkedDomainKey]);
            expect(result.current[0]).not.toHaveProperty([unlinkedDomainKey]);
        });
    });

    describe('linkedPolicyIDs predicate filtering', () => {
        const combinedFeedKey = getCardFeedWithDomainID(oauthFeed, domainID);

        const setupDomainFeed = async (companyCardSettings: {preferredPolicy: string; linkedPolicyIDs?: string[]}) => {
            await Onyx.merge(`${ONYXKEYS.COLLECTION.POLICY}${policyID}`, {policyAccountID: 0});
            await Onyx.merge(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${domainID}`, {
                settings: {
                    companyCards: {
                        [oauthFeed]: {...companyCardSettings, liabilityType: 'corporate'},
                    },
                    oAuthAccountDetails: {
                        [oauthFeed]: {credentials: 'xxxx', expiration: 9999999999, accountList: ['Card 1']},
                    },
                },
            });
            await Onyx.merge(`${ONYXKEYS.COLLECTION.WORKSPACE_CARDS_LIST}${domainID}_${oauthFeed}`, {
                '123': {cardID: 123, cardName: 'Card 1'},
            });
            await waitForBatchedUpdates();
        };

        it('includes domain feeds when linkedPolicyIDs contains only an empty string and preferredPolicy matches', async () => {
            await setupDomainFeed({preferredPolicy: policyID, linkedPolicyIDs: ['']});

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            // The combined feed key contains '.', so wrap it in an array to disable
            // jest's nested-path interpretation in toHaveProperty.
            await waitFor(() => expect(result.current[0]).toHaveProperty([combinedFeedKey]));
        });

        it('includes domain feeds when linkedPolicyIDs is an empty array and preferredPolicy matches', async () => {
            await setupDomainFeed({preferredPolicy: policyID, linkedPolicyIDs: []});

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[0]).toHaveProperty([combinedFeedKey]));
        });

        it('excludes feeds when linkedPolicyIDs explicitly lists other policies and preferredPolicy does not match', async () => {
            await setupDomainFeed({preferredPolicy: 'OTHER_POLICY', linkedPolicyIDs: ['OTHER_POLICY']});

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            // Wait for the hook to finish loading before asserting absence, so the negative
            // assertion can't pass vacuously while Onyx is still hydrating.
            await waitFor(() => expect(result.current[1].status).toBe('loaded'));
            expect(result.current[0]).not.toHaveProperty([combinedFeedKey]);
        });

        it('includes feeds when policyID is one of multiple meaningful entries in linkedPolicyIDs', async () => {
            await setupDomainFeed({preferredPolicy: 'OTHER_POLICY', linkedPolicyIDs: ['OTHER_POLICY', policyID]});

            const {result} = renderHook(() => useCardFeeds(policyID));
            await waitForBatchedUpdates();

            await waitFor(() => expect(result.current[0]).toHaveProperty([combinedFeedKey]));
        });
    });
});

import {getOwnedPaidPolicies, isOwnedPaidPolicy} from '@libs/PolicyUtils';
import {isAnnualSubscriptionRunning} from '@libs/SubscriptionUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Policy} from '@src/types/onyx';

import type {OnyxCollection} from 'react-native-onyx';

import useOnyx from './useOnyx';

function useSubscriptionPlan() {
    const [userMetadata] = useOnyx(ONYXKEYS.USER_METADATA);
    const [isAnnualRunning] = useOnyx(ONYXKEYS.NVP_PRIVATE_SUBSCRIPTION, {selector: isAnnualSubscriptionRunning});

    // Only the plan type leaves the selector, so changes to unrelated workspaces do not re-render the consumers.
    // Workspaces in which the user is the owner and the type is either corporate (control) or team (collect) count.
    const selector = (policies: OnyxCollection<Policy>) => {
        let ownerPolicies = getOwnedPaidPolicies(policies, userMetadata?.accountID);

        // Archiving does not end an annual subscription, so its owner still needs the page to manage it.
        if (!ownerPolicies.length && isAnnualRunning) {
            ownerPolicies = Object.values(policies ?? {}).filter((policy): policy is Policy => isOwnedPaidPolicy(policy, userMetadata?.accountID));
        }

        if (!ownerPolicies.length) {
            return null;
        }

        // Corporate (control) workspace is supposed to be the higher priority
        return ownerPolicies.some((policy) => policy?.type === CONST.POLICY.TYPE.CORPORATE) ? CONST.POLICY.TYPE.CORPORATE : CONST.POLICY.TYPE.TEAM;
    };
    const [subscriptionPlan] = useOnyx(ONYXKEYS.COLLECTION.POLICY, {selector});

    return subscriptionPlan ?? null;
}

export default useSubscriptionPlan;

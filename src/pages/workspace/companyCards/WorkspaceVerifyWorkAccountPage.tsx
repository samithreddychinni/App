import ValidateCodeActionContent from '@components/ValidateCodeActionModal/ValidateCodeActionContent';

import useLocalize from '@hooks/useLocalize';
import useOnyx from '@hooks/useOnyx';
import usePrimaryContactMethod from '@hooks/usePrimaryContactMethod';

import {getCardFeedWithDomainID} from '@libs/CardUtils';
import {getMicroSecondOnyxErrorWithTranslationKey} from '@libs/ErrorUtils';
import {expensifyLoginsSelector} from '@libs/UserUtils';

import Navigation from '@navigation/Navigation';
import type {PlatformStackScreenProps} from '@navigation/PlatformStackNavigation/types';
import type {SettingsNavigatorParamList} from '@navigation/types';

import AccessOrNotFoundWrapper from '@pages/workspace/AccessOrNotFoundWrapper';

import {updateSelectedFeed} from '@userActions/Card';
import {linkCardFeedToPolicy} from '@userActions/CompanyCards';
import {clearGetAccessiblePoliciesErrors, validateUserAndGetAccessiblePolicies} from '@userActions/Policy/Policy';
import {resendValidateCode} from '@userActions/User';

import CONST from '@src/CONST';
import type {TranslationPaths} from '@src/languages/types';
import ONYXKEYS from '@src/ONYXKEYS';
import type SCREENS from '@src/SCREENS';
import type {CompanyCardFeedWithNumber} from '@src/types/onyx/CardFeeds';
import type {Errors} from '@src/types/onyx/OnyxCommon';

import React, {useEffect, useRef, useState} from 'react';

type WorkspaceVerifyWorkAccountPageProps = PlatformStackScreenProps<SettingsNavigatorParamList, typeof SCREENS.WORKSPACE.COMPANY_CARD_VERIFY_WORK_EMAIL>;

type WorkspaceVerifyWorkAccountPageContentProps = Pick<WorkspaceVerifyWorkAccountPageProps, 'route'>;

function WorkspaceVerifyWorkAccountPageContent({route}: WorkspaceVerifyWorkAccountPageContentProps) {
    const {policyID, feed} = route.params;
    const {translate} = useLocalize();
    const [loginList] = useOnyx(ONYXKEYS.LOGINS, {selector: expensifyLoginsSelector});
    const workEmail = usePrimaryContactMethod();
    const workEmailLoginKey = workEmail ? Object.keys(loginList ?? {}).find((login) => login.toLowerCase() === workEmail.toLowerCase()) : undefined;

    const [getAccessiblePoliciesAction] = useOnyx(ONYXKEYS.VALIDATE_USER_AND_GET_ACCESSIBLE_POLICIES);
    const isWorkEmailValidated = workEmailLoginKey ? !!loginList?.[workEmailLoginKey]?.validatedDate : false;
    // The route value is `${fundID}_${feed}`. Split at the first '_' only, because names like plaid.ins_123 contain one.
    const separatorIndex = feed.indexOf('_');
    const fundID = Number(feed.slice(0, separatorIndex));
    const feedName = feed.slice(separatorIndex + 1) as CompanyCardFeedWithNumber;
    // Read the domain key directly because unlinked and 0-card CSV feeds are omitted from active-policy feed maps.
    const [feedSettings] = useOnyx(`${ONYXKEYS.COLLECTION.SHARED_NVP_PRIVATE_DOMAIN_MEMBER}${fundID || CONST.DEFAULT_NUMBER_ID}`, {
        selector: (cardFeeds) => cardFeeds?.settings?.companyCards?.[feedName],
    });
    const [linkAttempt, setLinkAttempt] = useState(0);
    const requestedAttempt = useRef<number | undefined>(undefined);
    const hasLinkFailed = useRef(false);
    const [feedWithError, setFeedWithError] = useState<{error?: Errors} | undefined>(undefined);
    const [loading, setLoading] = useState(false);
    const isMounted = useRef(true);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    const sendValidateCode = () => {
        if (!workEmail) {
            return;
        }
        resendValidateCode({reasonCode: null}, workEmail);
    };

    const validateAccountAndMerge = (validateCode: string) => {
        // The email is already validated when linking fails, so submitting again only retries the link.
        if (hasLinkFailed.current) {
            hasLinkFailed.current = false;
            setLinkAttempt(linkAttempt + 1);
            return;
        }
        validateUserAndGetAccessiblePolicies(validateCode);
    };

    const onDismissError = () => {
        setFeedWithError(undefined);
    };

    useEffect(() => {
        // Wait for the feed to load from Onyx, so an unknown feed or a missing country is never sent. The ref allows one request per attempt, even if the feed updates.
        if (!feedSettings || !isWorkEmailValidated || requestedAttempt.current === linkAttempt) {
            return;
        }
        requestedAttempt.current = linkAttempt;
        setLoading(true);
        const feedValue = getCardFeedWithDomainID(feedName, fundID);
        linkCardFeedToPolicy(fundID, policyID, CONST.COMPANY_CARD.LINK_FEED_TYPE.COMPANY_CARD, feedSettings.country, feedName)
            .then(() => {
                updateSelectedFeed(feedValue, policyID);
                // If the user already left, closing would dismiss whatever they opened since.
                if (!isMounted.current) {
                    return;
                }
                Navigation.closeRHPFlow();
            })
            .catch((error: TranslationPaths) => {
                hasLinkFailed.current = true;
                setFeedWithError({
                    error: getMicroSecondOnyxErrorWithTranslationKey(error),
                });
            })
            .finally(() => {
                setLoading(false);
            });
    }, [feedName, feedSettings, fundID, isWorkEmailValidated, linkAttempt, policyID]);

    return (
        <ValidateCodeActionContent
            handleSubmitForm={validateAccountAndMerge}
            sendValidateCode={sendValidateCode}
            validateCodeActionErrorField="getAccessiblePolicies"
            clearError={feedWithError?.error ? onDismissError : clearGetAccessiblePoliciesErrors}
            isLoading={loading || getAccessiblePoliciesAction?.loading}
            validateError={feedWithError?.error ? feedWithError?.error : getAccessiblePoliciesAction?.errors}
            title={translate('onboarding.workEmailValidation.title')}
            descriptionPrimary={translate('onboarding.workEmailValidation.securityCodeSent', workEmail)}
            onClose={() => {
                Navigation.goBack();
            }}
        />
    );
}

function WorkspaceVerifyWorkAccountPage({route}: WorkspaceVerifyWorkAccountPageProps) {
    const {policyID} = route.params;

    return (
        <AccessOrNotFoundWrapper
            policyID={policyID}
            featureName={CONST.POLICY.MORE_FEATURES.ARE_COMPANY_CARDS_ENABLED}
            policyFeature={CONST.POLICY.POLICY_FEATURE.COMPANY_CARDS}
            policyFeatureAccess={CONST.POLICY.POLICY_FEATURE_ACCESS.WRITE}
        >
            <WorkspaceVerifyWorkAccountPageContent route={route} />
        </AccessOrNotFoundWrapper>
    );
}

export default WorkspaceVerifyWorkAccountPage;

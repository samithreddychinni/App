import BaseWidgetItem from '@components/BaseWidgetItem';

import {useMemoizedLazyExpensifyIcons} from '@hooks/useLazyAsset';
import useLocalize from '@hooks/useLocalize';

import Navigation from '@libs/Navigation/Navigation';

import CONST from '@src/CONST';
import ROUTES from '@src/ROUTES';
import type {PolicyConnectionName} from '@src/types/onyx/Policy';

import type {ValueOf} from 'type-fest';

import React from 'react';

type FixPolicyConnectionProps = {
    /** The connection name that has an error */
    connectionName: PolicyConnectionName;

    /** The policy ID associated with this connection */
    policyID: string;

    /** The policy name associated with this connection */
    policyName: string;

    /** Human-readable integration name to render (e.g. "QuickBooks Online", "Gusto", "BambooHR"). */
    integrationName: string;
};

function FixPolicyConnection({connectionName, policyID, policyName, integrationName}: FixPolicyConnectionProps) {
    const {translate} = useLocalize();
    const icons = useMemoizedLazyExpensifyIcons(['Connect']);

    const subtitle = policyName
        ? translate('homePage.timeSensitiveSection.fixPolicyConnection.subtitle', {policyName})
        : translate('homePage.timeSensitiveSection.fixPolicyConnection.defaultSubtitle');

    const isHRConnection = (CONST.POLICY.CONNECTIONS.HR_CONNECTION_NAMES as readonly PolicyConnectionName[]).includes(connectionName);
    const isRecruitingConnection = (CONST.POLICY.CONNECTIONS.RECRUITING_CONNECTION_NAMES as readonly PolicyConnectionName[]).includes(connectionName);
    let fixTab: ValueOf<typeof CONST.TAB.CONNECTIONS> = CONST.TAB.CONNECTIONS.ACCOUNTING;
    if (isHRConnection) {
        fixTab = CONST.TAB.CONNECTIONS.PEOPLE;
    } else if (isRecruitingConnection) {
        fixTab = CONST.TAB.CONNECTIONS.RECRUITING;
    }
    const fixRoute = ROUTES.WORKSPACE_CONNECTIONS.getRoute(policyID, undefined, undefined, undefined, undefined, fixTab);

    return (
        <BaseWidgetItem
            sentryLabel={CONST.SENTRY_LABEL.HOME_PAGE.TIME_SENSITIVE_ITEM.FIX_POLICY_CONNECTION}
            buttonSentryLabel={CONST.SENTRY_LABEL.HOME_PAGE.TIME_SENSITIVE_ITEM_BUTTON.FIX_POLICY_CONNECTION}
            icon={icons.Connect}
            title={translate('homePage.timeSensitiveSection.fixPolicyConnection.title', {integrationName})}
            subtitle={subtitle}
            ctaText={translate('homePage.timeSensitiveSection.ctaFix')}
            onCtaPress={() => Navigation.navigate(fixRoute)}
            buttonVariant={CONST.BUTTON_VARIANT.DANGER}
        />
    );
}

export default FixPolicyConnection;

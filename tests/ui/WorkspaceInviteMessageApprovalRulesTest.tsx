import {act, fireEvent, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import {addMembersToWorkspace} from '@libs/actions/Policy/Member';
import {importApprovalWorkflowRules} from '@libs/actions/Workflow';

import WorkspaceInviteMessageComponent from '@pages/workspace/members/WorkspaceInviteMessageComponent';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Route} from '@src/ROUTES';
import type {Policy} from '@src/types/onyx';
import type {CurrentUserPersonalDetails, PersonalDetailsList} from '@src/types/onyx/PersonalDetails';

import {PortalProvider} from '@gorhom/portal';
import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import Onyx from 'react-native-onyx';

import {buildPersonalDetails, translateLocal} from '../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

const POLICY_ID = 'invite-approval-rules-test-policy';
const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_ACCOUNT_ID = 1;
const SUBMITTER_EMAIL = 'submitter@example.com';
const APPROVER_EMAIL = 'approver@example.com';
const INVITEE_EMAIL = 'invitee@example.com';
const INVITEE_ACCOUNT_ID = 4;
const MEMBERS_ROUTE = `workspaces/${POLICY_ID}/members` as Route;

jest.mock('@react-navigation/native', () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const actualNav = jest.requireActual('@react-navigation/native');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return {
        ...actualNav,
        useIsFocused: () => true,
        usePreventRemove: jest.fn(),
    };
});

jest.mock('@libs/Navigation/Navigation', () => ({
    goBack: jest.fn(),
    navigate: jest.fn(),
    getActiveRoute: jest.fn(() => ''),
    getActiveRouteWithoutParams: jest.fn(() => ''),
    isNavigationReady: jest.fn(() => Promise.resolve()),
    dismissModal: jest.fn(),
}));

jest.mock('@libs/actions/Policy/Member', () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const actual = jest.requireActual('@libs/actions/Policy/Member');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return {
        ...actual,
        addMembersToWorkspace: jest.fn(),
    };
});

jest.mock('@libs/actions/Workflow', () => {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const actual = jest.requireActual('@libs/actions/Workflow');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-return
    return {
        ...actual,
        importApprovalWorkflowRules: jest.fn(),
    };
});

const addMembersToWorkspaceMock = jest.mocked(addMembersToWorkspace);
const importApprovalWorkflowRulesMock = jest.mocked(importApprovalWorkflowRules);

/** An Advanced workspace: the admin is the default approver and the submitter has their own workflow with the approver */
const policy = {
    id: POLICY_ID,
    name: 'Test Workspace',
    type: CONST.POLICY.TYPE.CORPORATE,
    role: CONST.POLICY.ROLE.ADMIN,
    owner: ADMIN_EMAIL,
    employeeList: {
        [ADMIN_EMAIL]: {email: ADMIN_EMAIL, submitsTo: ADMIN_EMAIL, role: CONST.POLICY.ROLE.ADMIN},
        [SUBMITTER_EMAIL]: {email: SUBMITTER_EMAIL, submitsTo: APPROVER_EMAIL, role: CONST.POLICY.ROLE.USER},
        [APPROVER_EMAIL]: {email: APPROVER_EMAIL, submitsTo: ADMIN_EMAIL, role: CONST.POLICY.ROLE.USER},
    },
    approver: ADMIN_EMAIL,
    approvalMode: CONST.POLICY.APPROVAL_MODE.ADVANCED,
    areWorkflowsEnabled: true,
    outputCurrency: 'USD',
    avatarURL: '',
    pendingAction: null,
    errors: {},
} as Policy;

const currentUserPersonalDetails = {
    accountID: ADMIN_ACCOUNT_ID,
    login: ADMIN_EMAIL,
    email: ADMIN_EMAIL,
    displayName: 'admin',
} as CurrentUserPersonalDetails;

async function inviteWithApprover(approverEmail: string, betas: string[]) {
    await act(async () => {
        await Onyx.set(ONYXKEYS.BETAS, betas);
        await Onyx.set(`${ONYXKEYS.COLLECTION.WORKSPACE_INVITE_APPROVER_DRAFT}${POLICY_ID}`, approverEmail);
        await waitForBatchedUpdatesWithAct();
    });
    render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
            <PortalProvider>
                <NavigationContainer>
                    <WorkspaceInviteMessageComponent
                        policy={policy}
                        policyID={POLICY_ID}
                        backTo={MEMBERS_ROUTE}
                        currentUserPersonalDetails={currentUserPersonalDetails}
                    />
                </NavigationContainer>
            </PortalProvider>
        </ComposeProviders>,
    );
    await waitForBatchedUpdatesWithAct();
    fireEvent.press(screen.getByText(translateLocal('common.invite')));
    await waitForBatchedUpdatesWithAct();
}

describe('WorkspaceInviteMessageComponent - approver picked at invite on a workspace using approval workflow rules', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await act(async () => {
            await Onyx.clear();
            await Onyx.set(ONYXKEYS.NVP_PREFERRED_LOCALE, CONST.LOCALES.EN);
            await Onyx.set(`${ONYXKEYS.COLLECTION.POLICY}${POLICY_ID}`, policy);
            await Onyx.set(ONYXKEYS.PERSONAL_DETAILS_LIST, {
                [ADMIN_ACCOUNT_ID]: buildPersonalDetails(ADMIN_EMAIL, ADMIN_ACCOUNT_ID, 'admin'),
                [INVITEE_ACCOUNT_ID]: buildPersonalDetails(INVITEE_EMAIL, INVITEE_ACCOUNT_ID, 'invitee'),
            } satisfies PersonalDetailsList);
            await Onyx.merge(ONYXKEYS.SESSION, {email: ADMIN_EMAIL, accountID: ADMIN_ACCOUNT_ID});
            await Onyx.set(`${ONYXKEYS.COLLECTION.WORKSPACE_INVITE_MEMBERS_DRAFT}${POLICY_ID}`, {[INVITEE_EMAIL]: INVITEE_ACCOUNT_ID});
            await waitForBatchedUpdatesWithAct();
        });
    });

    afterEach(async () => {
        await act(async () => {
            await Onyx.clear();
            await waitForBatchedUpdatesWithAct();
        });
    });

    it('moves the invited member to the workflow of the approver the admin picked', async () => {
        // Given a workspace whose workflows are read from approval workflow rules, which ignore the submitsTo the invite sends
        // When the admin invites a member and picks an approver other than the default one
        await inviteWithApprover(APPROVER_EMAIL, [CONST.BETAS.MULTIPLE_APPROVERS]);

        // Then the member is invited and also saved into the picked approver's workflow rules, so the pick is not lost
        expect(addMembersToWorkspaceMock).toHaveBeenCalledTimes(1);
        expect(importApprovalWorkflowRulesMock).toHaveBeenCalledTimes(1);
        const [params] = importApprovalWorkflowRulesMock.mock.calls.at(0) ?? [];
        expect(params?.members).toEqual([{email: INVITEE_EMAIL, approvers: [{email: APPROVER_EMAIL}]}]);
        expect(params?.addedMemberEmails).toEqual([INVITEE_EMAIL]);
    });

    it('leaves the invited member in the default workflow when the default approver is kept', async () => {
        // Given a workspace using approval workflow rules
        // When the admin keeps the default approver
        await inviteWithApprover(ADMIN_EMAIL, [CONST.BETAS.MULTIPLE_APPROVERS]);

        // Then the backend's placement in the default workflow is already right, so no rules are saved
        expect(addMembersToWorkspaceMock).toHaveBeenCalledTimes(1);
        expect(importApprovalWorkflowRulesMock).not.toHaveBeenCalled();
    });

    it('relies on submitsTo when the workspace does not use approval workflow rules', async () => {
        // Given a workspace whose workflows are still read from each member's submitsTo
        // When the admin picks a non-default approver
        await inviteWithApprover(APPROVER_EMAIL, []);

        // Then the approver sent with the invite is enough, so no rules are saved
        expect(addMembersToWorkspaceMock.mock.lastCall?.[8]?.approverEmail).toBe(APPROVER_EMAIL);
        expect(importApprovalWorkflowRulesMock).not.toHaveBeenCalled();
    });
});

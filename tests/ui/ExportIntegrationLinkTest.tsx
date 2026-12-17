import {fireEvent, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {CurrentUserPersonalDetailsProvider} from '@components/CurrentUserPersonalDetailsProvider';
import ExportIntegration from '@components/ReportActionItem/ExportIntegration';
import HTMLEngineProvider from '@components/HTMLEngineProvider';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';

import {explain} from '@libs/actions/Report';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Report, ReportAction} from '@src/types/onyx';

import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@libs/actions/Report', () => {
    const actual = jest.requireActual<Record<string, unknown>>('@libs/actions/Report');
    return {...actual, explain: jest.fn()};
});

const originalReport = {reportID: 'report1', type: CONST.REPORT.TYPE.EXPENSE} as Report;
const EXPORT_URL = 'https://qbo.intuit.com/app/bill?txnId=1';

function buildExportAction(extraOriginalMessage: Record<string, unknown>) {
    return {
        reportActionID: 'export1',
        actorAccountID: CONST.ACCOUNT_ID.CONCIERGE,
        actionName: CONST.REPORT.ACTIONS.TYPE.EXPORTED_TO_INTEGRATION,
        created: '2026-12-17 10:00:00.000',
        message: [{type: 'COMMENT', html: 'exported', text: 'exported'}],
        originalMessage: {label: 'QuickBooks Online', reimbursableUrls: [EXPORT_URL], ...extraOriginalMessage},
    } as unknown as ReportAction<typeof CONST.REPORT.ACTIONS.TYPE.EXPORTED_TO_INTEGRATION>;
}

function renderExport(action: ReportAction<typeof CONST.REPORT.ACTIONS.TYPE.EXPORTED_TO_INTEGRATION>) {
    return render(
        <ComposeProviders components={[OnyxListItemProvider, CurrentUserPersonalDetailsProvider, LocaleContextProvider, HTMLEngineProvider, NavigationContainer]}>
            <ExportIntegration
                action={action}
                originalReport={originalReport}
            />
        </ComposeProviders>,
    );
}

describe('ExportIntegration links', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    it.each([
        ['without reasoning', {}],
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- hasReasoning() reads the deprecated field for actions stored before the original-message migration.
        ['with reasoning', {reasoning: 'Because the policy exports automatically.'}],
    ])('renders the export link %s as a comment link with its own context menu', async (_description, extraOriginalMessage) => {
        // Given an export message whose link is a hyperlink to the exported record
        renderExport(buildExportAction(extraOriginalMessage));
        await waitForBatchedUpdatesWithAct();

        // When the export link is looked up by its URL, which only the comment anchor's Pressable exposes as its accessibility label
        const link = screen.getByLabelText(EXPORT_URL);

        // Then the link is wrapped in the comment anchor, because only that anchor shows the URL tooltip and the link context menu instead of leaving the right-click to the message menu
        expect(link).toBeOnTheScreen();
        expect(screen.getByText(/out-of-pocket expenses/).props.testID).toBe('a');
    });

    it('keeps the sparkles icon next to the Explain link', async () => {
        // Given an export message with reasoning, so the Explain link carries the sparkles icon
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- hasReasoning() reads the deprecated field for actions stored before the original-message migration.
        renderExport(buildExportAction({reasoning: 'Because the policy exports automatically.'}));
        await waitForBatchedUpdatesWithAct();

        // When the Explain link is rendered inside the comment anchor
        expect(screen.getByText('Explain')).toBeOnTheScreen();

        // Then the sparkles icon is rendered with it, because the anchor must render the icon element instead of treating it as an empty text node
        expect(JSON.stringify(screen.toJSON())).toContain('mock-expensify-icon-Sparkles');
    });

    it('still sends the Explain press to explain() when the message has reasoning', async () => {
        // Given an export message with reasoning, so the Explain link is rendered next to the export link
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- hasReasoning() reads the deprecated field for actions stored before the original-message migration.
        renderExport(buildExportAction({reasoning: 'Because the policy exports automatically.'}));
        await waitForBatchedUpdatesWithAct();

        // When the user presses Explain
        fireEvent.press(screen.getByText('Explain'));
        await waitForBatchedUpdatesWithAct();

        // Then the custom link handler still runs, because keeping the comment anchor must not drop the Explain handling
        expect(explain).toHaveBeenCalledTimes(1);
    });
});

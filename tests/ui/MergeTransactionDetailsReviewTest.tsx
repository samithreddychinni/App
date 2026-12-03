import {act, fireEvent, render, screen} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {CurrentUserPersonalDetailsProvider} from '@components/CurrentUserPersonalDetailsProvider';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import ScreenWrapper from '@components/ScreenWrapper';

import {setupMergeTransactionDataAndNavigate} from '@libs/actions/MergeTransaction';
import Navigation from '@libs/Navigation/Navigation';
import navigationRef from '@libs/Navigation/navigationRef';
import createPlatformStackNavigator from '@libs/Navigation/PlatformStackNavigation/createPlatformStackNavigator';

import DynamicConfirmationPage from '@pages/TransactionMerge/DynamicConfirmationPage';
import DynamicDetailsReviewPage from '@pages/TransactionMerge/DynamicDetailsReviewPage';
import MergeTransactionsListContent from '@pages/TransactionMerge/MergeTransactionsListContent';

import CONST from '@src/CONST';
import type {IOURequestType} from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';
import type {Policy, Report, Transaction} from '@src/types/onyx';

import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import Onyx from 'react-native-onyx';

import createRandomPolicy from '../utils/collections/policies';
import {createRandomReport} from '../utils/collections/reports';
import {createRandomDistanceRequestTransaction} from '../utils/collections/transaction';
import getOnyxValue from '../utils/getOnyxValue';
import * as TestHelper from '../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@hooks/useDynamicBackPath', () => jest.fn(() => ''));
// The merge list header is HTML, which needs a render engine these tests don't set up
jest.mock('@components/RenderHTML', () => jest.fn(() => null));

// The auto-merge entry point navigates itself, which the test drives by rendering the destination page directly
jest.mock('@libs/Navigation/Navigation', () => {
    const actualNavigation = jest.requireActual<{default: Record<string, unknown>}>('@libs/Navigation/Navigation');
    return {
        __esModule: true,
        default: {...actualNavigation.default, navigate: jest.fn()},
    };
});

const Stack = createPlatformStackNavigator<Record<string, {transactionID: string}>>();

TestHelper.setupGlobalFetchMock();

const MERGE_TRANSACTION_ID = 'mergeDistanceTransaction';
const DISTANCE_RATE_ID = 'distanceRateOfTheExcludingWorkspace';
const EXCLUDING_POLICY_ID = 'policyThatExcludesCommuterDistance';
const PLAIN_POLICY_ID = 'policyThatExcludesNothing';
const EXCLUDING_REPORT_ID = '4444';
const PLAIN_REPORT_ID = '5555';

const excludingPolicy: Policy = {
    ...createRandomPolicy(0, CONST.POLICY.TYPE.TEAM),
    id: EXCLUDING_POLICY_ID,
    name: 'Workspace that excludes 1 mile',
    commuterExclusions: {method: CONST.POLICY.COMMUTER_EXCLUSION_METHOD.FIXED_DISTANCE, fixedDistance: 1, fixedDistanceUnit: CONST.CUSTOM_UNITS.DISTANCE_UNIT_MILES},
};
const plainPolicy: Policy = {...createRandomPolicy(1, CONST.POLICY.TYPE.TEAM), id: PLAIN_POLICY_ID, name: 'Workspace that excludes nothing'};

const buildReport = (reportID: string, policyID: string, reportName: string): Report => ({
    ...createRandomReport(Number(reportID)),
    reportID,
    policyID,
    reportName,
    type: CONST.REPORT.TYPE.EXPENSE,
    stateNum: CONST.REPORT.STATE_NUM.OPEN,
    statusNum: CONST.REPORT.STATUS_NUM.OPEN,
});

const buildDistanceExpense = (transactionID: string, reportID: string, merchant: string, quantity: number, commuterExclusion?: number): Transaction => ({
    ...createRandomDistanceRequestTransaction(quantity),
    transactionID,
    reportID,
    merchant,
    modifiedMerchant: merchant,
    // A dollar per billed mile, so the amount and the distance stay readable against each other
    amount: -Math.round((commuterExclusion === undefined ? quantity : quantity - commuterExclusion) * 100),
    currency: CONST.CURRENCY.USD,
    created: '2026-08-01',
    iouRequestType: CONST.IOU.REQUEST_TYPE.DISTANCE_MAP,
    comment: {
        type: CONST.TRANSACTION.TYPE.CUSTOM_UNIT,
        customUnit: {
            name: CONST.CUSTOM_UNITS.NAME_DISTANCE,
            quantity,
            distanceUnit: CONST.CUSTOM_UNITS.DISTANCE_UNIT_MILES,
            ...(commuterExclusion !== undefined && {commuterExclusion, reimbursableDistance: quantity - commuterExclusion}),
        },
        waypoints: {waypoint0: {address: `${merchant} start`}, waypoint1: {address: `${merchant} end`}},
    },
});

// The expense being merged into lives on the workspace that excludes nothing, and the other one on the workspace that
// excludes a commuter mile, which is the combination that decides whether the merged expense gets a deduction
const targetExpense = buildDistanceExpense('targetTransaction', PLAIN_REPORT_ID, '10.20 mi @ $0.67 / mi', 10.2);
const sourceExpense = buildDistanceExpense('sourceTransaction', EXCLUDING_REPORT_ID, '4.49 mi @ $0.67 / mi', 4.49, 1);

describe('Merging distance expenses across workspaces', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        await act(async () => {
            await Onyx.clear();
            await Onyx.set(`${ONYXKEYS.COLLECTION.POLICY}${EXCLUDING_POLICY_ID}`, excludingPolicy);
            await Onyx.set(`${ONYXKEYS.COLLECTION.POLICY}${PLAIN_POLICY_ID}`, plainPolicy);
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${EXCLUDING_REPORT_ID}`, buildReport(EXCLUDING_REPORT_ID, EXCLUDING_POLICY_ID, 'Report that deducts'));
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${PLAIN_REPORT_ID}`, buildReport(PLAIN_REPORT_ID, PLAIN_POLICY_ID, 'Report that does not deduct'));
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${targetExpense.transactionID}`, targetExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${sourceExpense.transactionID}`, sourceExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${MERGE_TRANSACTION_ID}`, {
                targetTransactionID: targetExpense.transactionID,
                sourceTransactionID: sourceExpense.transactionID,
                eligibleTransactions: [targetExpense, sourceExpense],
            });
        });
        await waitForBatchedUpdatesWithAct();
    });

    const renderPage = async () => {
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <NavigationContainer ref={navigationRef}>
                    <Stack.Navigator>
                        <Stack.Screen
                            name={SCREENS.MERGE_TRANSACTION.DYNAMIC_DETAILS_PAGE}
                            component={DynamicDetailsReviewPage}
                            initialParams={{transactionID: MERGE_TRANSACTION_ID}}
                        />
                    </Stack.Navigator>
                </NavigationContainer>
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
    };

    const press = async (label: string) => {
        const option = screen.getAllByLabelText(label).at(0);
        if (!option) {
            throw new Error(`No option to select for ${label}`);
        }
        fireEvent.press(option);
        await waitForBatchedUpdatesWithAct();
    };

    it("applies the destination workspace's commuter exclusion to the distance that was selected", async () => {
        await renderPage();

        // When the distance of the expense from the workspace that excludes nothing is selected, and the merged expense
        // is put on the report of the workspace that excludes a commuter mile
        await press(targetExpense.merchant);
        await press('Report that deducts');

        // Then that workspace's exclusion is deducted from the selected 10.2 mile distance, and the amount pays for the
        // 9.2 miles that are left rather than for the whole trip
        const mergeTransaction = await getOnyxValue(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${MERGE_TRANSACTION_ID}`);
        expect(mergeTransaction?.customUnit?.commuterExclusion).toBe(1);
        expect(mergeTransaction?.customUnit?.reimbursableDistance).toBe(9.2);
        expect(mergeTransaction?.amount).toBe(920);

        // And the confirmation page shows the reimbursable distance, alongside the distance it was deducted from
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <NavigationContainer ref={navigationRef}>
                    <Stack.Navigator>
                        <Stack.Screen
                            name={SCREENS.MERGE_TRANSACTION.DYNAMIC_CONFIRMATION_PAGE}
                            component={DynamicConfirmationPage}
                            initialParams={{transactionID: MERGE_TRANSACTION_ID}}
                        />
                    </Stack.Navigator>
                </NavigationContainer>
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
        // Matched loosely because the unit label reads as either "mi" or "miles", depending on the field's short form flag
        expect(screen.getByLabelText(/^Distance • Original: 10\.20 mi, 9\.20 (mi|miles)$/)).toBeOnTheScreen();
    });

    it('deducts nothing when the merged expense is put on the report of a workspace that excludes nothing', async () => {
        await renderPage();

        // When the distance of the expense from the workspace that excludes a commuter mile is selected, but the merged
        // expense is put on the report of the workspace that excludes nothing
        await press(sourceExpense.merchant);
        await press('Report that does not deduct');

        // Then nothing is deducted from it, and the amount pays for the whole trip
        const mergeTransaction = await getOnyxValue(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${MERGE_TRANSACTION_ID}`);
        expect(mergeTransaction?.customUnit?.commuterExclusion).toBeUndefined();
        expect(mergeTransaction?.customUnit?.reimbursableDistance).toBeUndefined();
        expect(mergeTransaction?.amount).toBe(449);
    });
});

describe('Merging identical distance expenses without conflicts', () => {
    // Identical expenses on the same report leave nothing to resolve, so the merge skips the details review page and
    // builds the whole merge transaction in one pass
    const buildIdenticalExpense = (iouRequestType: IOURequestType): Transaction => {
        const expense = buildDistanceExpense('firstTransaction', EXCLUDING_REPORT_ID, '10.20 mi @ $1.00 / mi', 10.2);
        return {
            ...expense,
            iouRequestType,
            comment: {...expense.comment, customUnit: {...expense.comment?.customUnit, customUnitRateID: DISTANCE_RATE_ID}},
        };
    };

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    const setUpAndMerge = async (iouRequestType: IOURequestType) => {
        // The second expense is a copy so that every field matches and the merge has nothing to resolve
        const firstExpense = buildIdenticalExpense(iouRequestType);
        const secondExpense = {...firstExpense, transactionID: 'secondTransaction'};
        const report = buildReport(EXCLUDING_REPORT_ID, EXCLUDING_POLICY_ID, 'Report that deducts');

        await act(async () => {
            await Onyx.clear();
            await Onyx.set(`${ONYXKEYS.COLLECTION.POLICY}${EXCLUDING_POLICY_ID}`, excludingPolicy);
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${EXCLUDING_REPORT_ID}`, report);
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${firstExpense.transactionID}`, firstExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${secondExpense.transactionID}`, secondExpense);
        });
        await waitForBatchedUpdatesWithAct();

        await act(async () => {
            setupMergeTransactionDataAndNavigate(
                MERGE_TRANSACTION_ID,
                [firstExpense, secondExpense],
                (a: string, b: string) => a.localeCompare(b),
                TestHelper.translateLocal,
                () => 2,
                [report],
                false,
                false,
                [excludingPolicy, excludingPolicy],
            );
        });
        await waitForBatchedUpdatesWithAct();

        return getOnyxValue(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${MERGE_TRANSACTION_ID}`);
    };

    const renderConfirmationPage = async () => {
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
                <NavigationContainer ref={navigationRef}>
                    <Stack.Navigator>
                        <Stack.Screen
                            name={SCREENS.MERGE_TRANSACTION.DYNAMIC_CONFIRMATION_PAGE}
                            component={DynamicConfirmationPage}
                            initialParams={{transactionID: MERGE_TRANSACTION_ID}}
                        />
                    </Stack.Navigator>
                </NavigationContainer>
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
    };

    it('carries the distance and rate through to the confirmation page alongside the exclusion', async () => {
        // Given two identical map distance expenses on a report of a workspace that excludes 1 commuter mile
        // When they are merged with nothing to resolve
        const mergeTransaction = await setUpAndMerge(CONST.IOU.REQUEST_TYPE.DISTANCE_MAP);

        // Then the distance and rate reach the merge transaction rather than being replaced by the exclusion alone
        expect(mergeTransaction?.customUnit?.quantity).toBe(10.2);
        expect(mergeTransaction?.customUnit?.customUnitRateID).toBe(DISTANCE_RATE_ID);
        expect(mergeTransaction?.customUnit?.commuterExclusion).toBe(1);
        expect(mergeTransaction?.customUnit?.reimbursableDistance).toBe(9.2);
        expect(mergeTransaction?.amount).toBe(920);

        // And the confirmation page renders the reimbursable distance against the distance it was deducted from
        await renderConfirmationPage();
        // Matched loosely because the unit label reads as either "mi" or "miles", depending on the field's short form flag
        expect(screen.getByLabelText(/^Distance • Original: 10\.20 mi, 9\.20 (mi|miles)$/)).toBeOnTheScreen();
    });

    it('deducts nothing from a manually entered distance, which the workspace cannot recognize a commute in', async () => {
        // Given two identical manual distance expenses on a report of a workspace that excludes 1 commuter mile
        // When they are merged with nothing to resolve
        const mergeTransaction = await setUpAndMerge(CONST.IOU.REQUEST_TYPE.DISTANCE_MANUAL);

        // Then the whole distance is reimbursed, the same as creating the expense on that workspace would do
        expect(mergeTransaction?.customUnit?.quantity).toBe(10.2);
        expect(mergeTransaction?.customUnit?.customUnitRateID).toBe(DISTANCE_RATE_ID);
        expect(mergeTransaction?.customUnit?.commuterExclusion).toBeUndefined();
        expect(mergeTransaction?.customUnit?.reimbursableDistance).toBeUndefined();
        expect(mergeTransaction?.amount).toBe(1020);

        // And the confirmation page renders the whole distance, with no distance deducted from it
        await renderConfirmationPage();
        expect(screen.getByLabelText(/^Distance, 10\.20 (mi|miles)$/)).toBeOnTheScreen();
    });
});

describe('Confirming a cross-report merge on the confirmation page', () => {
    const OWNER_ACCOUNT_ID = 1;
    const ADMIN_ACCOUNT_ID = 2;

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    const renderConfirmationPageAs = async (accountID: number, eligibleTransactions?: Transaction[], liveSourceExpense: Transaction = sourceExpense) => {
        await act(async () => {
            await Onyx.clear();
            await Onyx.set(ONYXKEYS.SESSION, {accountID});
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${PLAIN_REPORT_ID}`, {...buildReport(PLAIN_REPORT_ID, PLAIN_POLICY_ID, 'First report'), ownerAccountID: OWNER_ACCOUNT_ID});
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${EXCLUDING_REPORT_ID}`, {
                ...buildReport(EXCLUDING_REPORT_ID, EXCLUDING_POLICY_ID, 'Second report'),
                ownerAccountID: OWNER_ACCOUNT_ID,
            });
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${targetExpense.transactionID}`, targetExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${sourceExpense.transactionID}`, liveSourceExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${MERGE_TRANSACTION_ID}`, {
                targetTransactionID: targetExpense.transactionID,
                sourceTransactionID: sourceExpense.transactionID,
                reportID: PLAIN_REPORT_ID,
                eligibleTransactions,
            });
        });
        render(
            <ComposeProviders components={[OnyxListItemProvider, CurrentUserPersonalDetailsProvider, LocaleContextProvider]}>
                <NavigationContainer ref={navigationRef}>
                    <Stack.Navigator>
                        <Stack.Screen
                            name={SCREENS.MERGE_TRANSACTION.DYNAMIC_CONFIRMATION_PAGE}
                            component={DynamicConfirmationPage}
                            initialParams={{transactionID: MERGE_TRANSACTION_ID}}
                        />
                    </Stack.Navigator>
                </NavigationContainer>
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
        return screen.queryByText(TestHelper.translateLocal('transactionMerge.confirmationPage.confirmButton'));
    };

    it('does not let a non-owner submit a restored merge of distance expenses on two reports', async () => {
        // Given a stored merge of two distance expenses on another member's reports
        // When an admin opens its confirmation page
        const confirmButton = await renderConfirmationPageAs(ADMIN_ACCOUNT_ID);

        // Then it cannot be submitted because the backend would reject it
        expect(confirmButton).not.toBeOnTheScreen();
    });

    it('does not let a non-owner submit when the picked expense moved to another report after it was picked', async () => {
        // Given a stored copy of the picked expense that still has it on the same report as the other one
        const staleCopy = {...sourceExpense, reportID: PLAIN_REPORT_ID};

        // When an admin opens the confirmation page after the expense moved to another report
        const confirmButton = await renderConfirmationPageAs(ADMIN_ACCOUNT_ID, [staleCopy]);

        // Then it cannot be submitted because the current pair is one the backend rejects
        expect(confirmButton).not.toBeOnTheScreen();
    });

    it('does not let even the owner submit once the picked expense has been split', async () => {
        // Given a stored copy of the picked expense from before it was split
        const storedCopy = sourceExpense;

        // When the owner opens the confirmation page after the original moved to the split report
        const confirmButton = await renderConfirmationPageAs(OWNER_ACCOUNT_ID, [storedCopy], {...sourceExpense, reportID: CONST.REPORT.SPLIT_REPORT_ID});

        // Then it cannot be submitted because the backend would reject it
        expect(confirmButton).not.toBeOnTheScreen();
    });

    it('lets the owner submit the same merge', async () => {
        // Given the same stored merge
        // When the owner of both reports opens its confirmation page
        const confirmButton = await renderConfirmationPageAs(OWNER_ACCOUNT_ID);

        // Then it can be submitted
        expect(confirmButton).toBeOnTheScreen();
    });
});

describe('Continuing from the merge list', () => {
    const OWNER_ACCOUNT_ID = 1;
    const ADMIN_ACCOUNT_ID = 2;
    // A second candidate on the starting expense's report keeps the list from being empty
    const sameReportExpense = buildDistanceExpense('sameReportTransaction', PLAIN_REPORT_ID, '2.00 mi @ $1.00 / mi', 2);

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    const pressContinueAs = async (accountID: number, storedSourceExpense: Transaction = sourceExpense) => {
        const mergeTransaction = {
            targetTransactionID: targetExpense.transactionID,
            sourceTransactionID: sourceExpense.transactionID,
            eligibleTransactions: [storedSourceExpense, sameReportExpense],
        };
        await act(async () => {
            await Onyx.clear();
            await Onyx.set(ONYXKEYS.SESSION, {accountID});
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${PLAIN_REPORT_ID}`, {...buildReport(PLAIN_REPORT_ID, PLAIN_POLICY_ID, 'First report'), ownerAccountID: OWNER_ACCOUNT_ID});
            await Onyx.set(`${ONYXKEYS.COLLECTION.REPORT}${EXCLUDING_REPORT_ID}`, {
                ...buildReport(EXCLUDING_REPORT_ID, EXCLUDING_POLICY_ID, 'Second report'),
                ownerAccountID: OWNER_ACCOUNT_ID,
            });
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${targetExpense.transactionID}`, targetExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.TRANSACTION}${sourceExpense.transactionID}`, sourceExpense);
            await Onyx.set(`${ONYXKEYS.COLLECTION.MERGE_TRANSACTION}${targetExpense.transactionID}`, mergeTransaction);
        });
        render(
            <ComposeProviders components={[OnyxListItemProvider, CurrentUserPersonalDetailsProvider, LocaleContextProvider]}>
                <NavigationContainer ref={navigationRef}>
                    <Stack.Navigator>
                        <Stack.Screen name="mergeList">
                            {() => (
                                <ScreenWrapper testID="mergeList">
                                    <MergeTransactionsListContent
                                        transactionID={targetExpense.transactionID}
                                        mergeTransaction={mergeTransaction}
                                    />
                                </ScreenWrapper>
                            )}
                        </Stack.Screen>
                    </Stack.Navigator>
                </NavigationContainer>
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
        jest.mocked(Navigation.navigate).mockClear();
        fireEvent.press(screen.getByText(TestHelper.translateLocal('common.continue')));
        await waitForBatchedUpdatesWithAct();
    };

    it('does not continue with a picked expense that was filtered out of the list', async () => {
        // Given a picked distance expense on another report of another member
        // When an admin presses Continue
        await pressContinueAs(ADMIN_ACCOUNT_ID);

        // Then nothing happens because that pair is no longer offered
        expect(Navigation.navigate).not.toHaveBeenCalled();
    });

    it('does not continue when the picked expense moved to another report after it was picked', async () => {
        // Given a stored copy of the pick that still has it on the starting expense's report
        const staleCopy = {...sourceExpense, reportID: PLAIN_REPORT_ID};

        // When an admin presses Continue after the expense moved to another report
        await pressContinueAs(ADMIN_ACCOUNT_ID, staleCopy);

        // Then nothing happens because the current pair is no longer offered
        expect(Navigation.navigate).not.toHaveBeenCalled();
    });

    it('continues with the same pick for the owner', async () => {
        // Given the same pick
        // When the owner of both reports presses Continue
        await pressContinueAs(OWNER_ACCOUNT_ID);

        // Then the merge moves to the next step
        expect(Navigation.navigate).toHaveBeenCalled();
    });
});

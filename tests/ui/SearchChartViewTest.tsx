import {act, render} from '@testing-library/react-native';

import {BarChart, LineChart, PieChart} from '@components/Charts';
import {X_AXIS_LABEL_MIN_GAP_NARROW} from '@components/Charts/VictoryTheme';
import ComposeProviders from '@components/ComposeProviders';
import {CurrencyListContextProvider} from '@components/CurrencyListContextProvider';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import SearchChartView from '@components/Search/SearchChartView';
import type {GroupedItem} from '@components/Search/types';

import Navigation from '@libs/Navigation/Navigation';
import type {SearchKey} from '@libs/SearchKeyUtils';
import {buildSearchQueryJSON} from '@libs/SearchQueryUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import React from 'react';
import Onyx from 'react-native-onyx';

import currencyList from '../unit/currencyList.json';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@components/Charts', () => ({BarChart: jest.fn(() => null), LineChart: jest.fn(() => null), PieChart: jest.fn(() => null)}));
jest.mock('@libs/Navigation/Navigation', () => ({__esModule: true, default: {navigate: jest.fn()}}));

const mockUseResponsiveLayout = jest.fn(() => ({shouldUseNarrowLayout: false}));
jest.mock('@hooks/useResponsiveLayout', () => () => mockUseResponsiveLayout());

let mockCurrentSearchKey: SearchKey | undefined;
jest.mock('@components/Search/SearchContext', () => ({useSearchQueryActions: () => ({getCurrentSearchKey: () => mockCurrentSearchKey})}));

const DATA: GroupedItem[] = ['Marketing', 'Sales'].map((tag) => ({
    groupedBy: CONST.SEARCH.GROUP_BY.TAG,
    tag,
    formattedTag: tag,
    keyForList: tag,
    total: 10000,
    count: 1,
    percentOfTotal: 50,
    currency: CONST.CURRENCY.USD,
    transactions: [],
}));

describe('Search chart single-result fallback', () => {
    beforeAll(() => Onyx.init({keys: ONYXKEYS}));

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.set(ONYXKEYS.CURRENCY_LIST, currencyList);
        await waitForBatchedUpdatesWithAct();
    });

    afterEach(() => Onyx.clear());

    it.each([
        {resultCount: 1, shouldShowSinglePointAsBar: true, expectedView: CONST.SEARCH.VIEW.BAR},
        {resultCount: 2, shouldShowSinglePointAsBar: true, expectedView: CONST.SEARCH.VIEW.PIE},
        {resultCount: 1, shouldShowSinglePointAsBar: false, expectedView: CONST.SEARCH.VIEW.PIE},
    ])('renders $expectedView for $resultCount pie results with fallback=$shouldShowSinglePointAsBar', async ({resultCount, shouldShowSinglePointAsBar, expectedView}) => {
        // Given a pie query with one or multiple tag groups and an optional single-result fallback.
        const data = DATA.slice(0, resultCount);

        // When the shared chart renders the groups.
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider, CurrencyListContextProvider]}>
                <SearchChartView
                    queryJSON={undefined}
                    view={CONST.SEARCH.VIEW.PIE}
                    groupBy={CONST.SEARCH.GROUP_BY.TAG}
                    data={data}
                    shouldShowSinglePointAsBar={shouldShowSinglePointAsBar}
                />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();

        // Then Insights can show a single bar without changing ordinary pie queries or multi-result donuts.
        expect(jest.mocked(BarChart).mock.calls.length > 0).toBe(expectedView === CONST.SEARCH.VIEW.BAR);
        expect(jest.mocked(PieChart).mock.calls.length > 0).toBe(expectedView === CONST.SEARCH.VIEW.PIE);
    });
});

describe('Search chart drill-down', () => {
    beforeAll(() => Onyx.init({keys: ONYXKEYS}));

    beforeEach(async () => {
        jest.clearAllMocks();
        mockCurrentSearchKey = CONST.SEARCH.SEARCH_KEYS.EXPENSES;
        await Onyx.set(ONYXKEYS.CURRENCY_LIST, currencyList);
        await waitForBatchedUpdatesWithAct();
    });

    afterEach(() => Onyx.clear());

    it('opens the search that is current when the chart is pressed, not when it was rendered', async () => {
        // Given a chart that rendered while Expenses was the current search
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider, CurrencyListContextProvider]}>
                <SearchChartView
                    queryJSON={buildSearchQueryJSON('type:expense group-by:tag view:pie')}
                    view={CONST.SEARCH.VIEW.PIE}
                    groupBy={CONST.SEARCH.GROUP_BY.TAG}
                    data={DATA}
                />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();
        const chartProps = jest.mocked(PieChart).mock.lastCall?.[0];
        const pressedPoint = chartProps?.data.at(0);
        if (!chartProps?.onSlicePress || !pressedPoint) {
            throw new Error('The pie chart did not get a press handler and data');
        }

        // When the current search changes without rendering the chart again, and the user then presses a slice
        mockCurrentSearchKey = CONST.SEARCH.SEARCH_KEYS.REPORTS;
        act(() => chartProps.onSlicePress?.(pressedPoint, 0));

        // Then the link carries the new search key, because a stale one would highlight the wrong Spend tab
        expect(Navigation.navigate).toHaveBeenCalledTimes(1);
        expect(Navigation.navigate).toHaveBeenCalledWith(expect.stringContaining(`searchKey=${CONST.SEARCH.SEARCH_KEYS.REPORTS}`));
    });
});

describe('Search chart x-axis labels', () => {
    beforeAll(() => Onyx.init({keys: ONYXKEYS}));

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.set(ONYXKEYS.CURRENCY_LIST, currencyList);
        await waitForBatchedUpdatesWithAct();
    });

    afterEach(() => {
        mockUseResponsiveLayout.mockReturnValue({shouldUseNarrowLayout: false});
        return Onyx.clear();
    });

    const DAYS: GroupedItem[] = ['2025-12-03', '2025-12-31', '2026-12-08', '2026-12-10'].map((day) => ({
        groupedBy: CONST.SEARCH.GROUP_BY.DAY,
        day,
        formattedDay: day,
        shortFormattedDay: day,
        lineChartFormattedDay: day,
        keyForList: day,
        total: 10000,
        count: 1,
        currency: CONST.CURRENCY.USD,
        transactions: [],
    }));

    it.each([
        {view: CONST.SEARCH.VIEW.BAR, shouldUseNarrowLayout: true, labelSteps: [1, 3], labelMinGap: X_AXIS_LABEL_MIN_GAP_NARROW},
        {view: CONST.SEARCH.VIEW.LINE, shouldUseNarrowLayout: true, labelSteps: [3], labelMinGap: undefined},
        {view: CONST.SEARCH.VIEW.BAR, shouldUseNarrowLayout: false, labelSteps: [1, 2, 7, 14], labelMinGap: undefined},
    ])('gives a $view chart the label steps $labelSteps when narrow=$shouldUseNarrowLayout', async ({view, shouldUseNarrowLayout, labelSteps, labelMinGap}) => {
        // Given four day groups on a narrow or wide layout
        mockUseResponsiveLayout.mockReturnValue({shouldUseNarrowLayout});

        // When the chart renders them
        render(
            <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider, CurrencyListContextProvider]}>
                <SearchChartView
                    queryJSON={undefined}
                    view={view}
                    groupBy={CONST.SEARCH.GROUP_BY.DAY}
                    data={DAYS}
                />
            </ComposeProviders>,
        );
        await waitForBatchedUpdatesWithAct();

        // Then only a narrow bar chart tries to label every bar before falling back to the first and last ones
        const props = jest.mocked(view === CONST.SEARCH.VIEW.BAR ? BarChart : LineChart).mock.lastCall?.[0];
        expect(props?.labelSteps).toEqual(labelSteps);
        expect(props && 'labelMinGap' in props ? props.labelMinGap : undefined).toBe(labelMinGap);
    });
});

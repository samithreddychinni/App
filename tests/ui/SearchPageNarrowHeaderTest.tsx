import {act, render, screen} from '@testing-library/react-native';

import type {SearchQueryJSON} from '@components/Search/types';

import {buildSearchQueryJSON} from '@libs/SearchQueryUtils';

import SearchPageNarrow from '@pages/Search/SearchPageNarrow';

import type * as Reanimated from 'react-native-reanimated';
import type {ScrollEvent} from 'react-native-reanimated';

import React, {Activity} from 'react';
import {StyleSheet} from 'react-native';

import createMock from '../utils/createMock';

let mockScrollList: ((event: ScrollEvent) => void) | undefined;

// The shared mock creates a new shared value on every render, drops scroll handlers and has no clamp, so they are made to work here.
jest.mock('react-native-reanimated', () => {
    const {useState} = jest.requireActual<typeof React>('react');
    const reanimatedMock = jest.requireActual<typeof Reanimated>('react-native-reanimated/mock');
    return {
        ...reanimatedMock,
        useSharedValue: <T,>(initialValue: T) => useState(() => reanimatedMock.useSharedValue(initialValue))[0],
        clamp: (value: number, min: number, max: number) => Math.min(Math.max(value, min), max),
        withTiming: (value: number) => value,
        useAnimatedScrollHandler: ({onScroll}: {onScroll: (event: ScrollEvent) => void}) => onScroll,
    };
});

jest.mock('@react-navigation/native', () => ({
    ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
    useRoute: () => ({key: 'search', name: 'Search_Root', params: {}}),
    useNavigation: () => ({isFocused: () => true}),
    useFocusEffect: () => {},
    useIsFocused: () => true,
}));

jest.mock('@components/Search/SearchWithNavigationDeferredMount', () => ({
    __esModule: true,
    default: ({onSearchListScroll}: {onSearchListScroll: (event: ScrollEvent) => void}) => {
        mockScrollList = onSearchListScroll;
        return null;
    },
}));

jest.mock('@pages/Search/SearchPageNarrow/Switches', () => {
    const {View} = jest.requireActual<{View: React.ComponentType<{testID: string}>}>('react-native');
    return {
        SearchTypeMenuSwitch: () => null,
        SearchPageInputSwitch: () => <View testID="search-input" />,
        SearchActionsBarSwitch: () => null,
        SearchFiltersBarSwitch: () => null,
    };
});

jest.mock('@components/ScreenWrapper', () => ({__esModule: true, default: ({children}: {children: React.ReactNode}) => children}));
jest.mock('@components/ReceiptScanDropZone', () => ({__esModule: true, default: ({children}: {children: React.ReactNode}) => children}));
jest.mock('@components/Search/SearchSelectionFooter', () => ({__esModule: true, default: () => null}));
jest.mock('@hooks/useSearchLoadingState', () => ({__esModule: true, default: () => false}));

function getQueryJSON(query: string): SearchQueryJSON {
    const queryJSON = buildSearchQueryJSON(query);
    if (!queryJSON) {
        throw new Error(`Unparseable query: ${query}`);
    }
    return queryJSON;
}

const expenses = getQueryJSON('type:expense');
const reports = getQueryJSON('type:expense-report');

function getPage(queryJSON: SearchQueryJSON, contentQueryJSON: SearchQueryJSON, mode: 'visible' | 'hidden' = 'visible') {
    return (
        <Activity mode={mode}>
            <SearchPageNarrow
                queryJSON={queryJSON}
                contentQueryJSON={contentQueryJSON}
                isMobileSelectionModeEnabled={false}
                onSortPressedCallback={() => {}}
                searchOverlayContent={null}
                onSearchContentReady={() => {}}
                hasFilterBars={false}
                isOverlayActive={false}
            />
        </Activity>
    );
}

function scrollTo(y: number) {
    act(() => mockScrollList?.(createMock<ScrollEvent>({contentOffset: {x: 0, y}, contentSize: {width: 400, height: 10000}, layoutMeasurement: {width: 400, height: 600}})));
}

async function showPage(rerender: ReturnType<typeof render>['rerender'], queryJSON: SearchQueryJSON, contentQueryJSON = queryJSON) {
    // The second render reads what the effects of the first one wrote to the shared values.
    for (let i = 0; i < 2; i++) {
        rerender(getPage(queryJSON, contentQueryJSON));
        await act(async () => {});
    }
}

function getHeaderTop() {
    let node: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId('search-input', {includeHiddenElements: true});
    while (node) {
        const {top} = StyleSheet.flatten<{top?: number}>(node.props.style) ?? {};
        if (top !== undefined) {
            return top;
        }
        node = node.parent;
    }
    return undefined;
}

describe('SearchPageNarrow floating header', () => {
    async function renderScrolledExpenses() {
        const {rerender} = render(getPage(expenses, expenses));
        await act(async () => {});
        scrollTo(1000);
        await showPage(rerender, expenses);
        expect(getHeaderTop()).toBeLessThan(0);
        return rerender;
    }

    it('shows the header when the mounted page takes another search', async () => {
        // Given Expenses scrolled far enough to hide the header
        const rerender = await renderScrolledExpenses();

        // When the same page takes the Reports search, as the native Reports tab does
        await showPage(rerender, reports);

        // Then the header is shown, since the Reports list may be too short to ever scroll it back
        expect(getHeaderTop()).toBe(0);
    });

    it('keeps the header hidden when a covered page is revealed on the same search', async () => {
        // Given Expenses scrolled far enough to hide the header
        const rerender = await renderScrolledExpenses();
        const hiddenTop = getHeaderTop();

        // When the page is covered and revealed, which runs its effects again
        rerender(getPage(expenses, expenses, 'hidden'));
        await act(async () => {});
        await showPage(rerender, expenses);

        // Then the header stays where the list left it
        expect(getHeaderTop()).toBe(hiddenTop);
    });

    it('measures the new list from its own top', async () => {
        // Given the page switched from a scrolled Expenses list to Reports
        const rerender = await renderScrolledExpenses();
        await showPage(rerender, reports);

        // When the Reports list is scrolled down a little
        scrollTo(20);
        await showPage(rerender, reports);

        // Then the header moves by that distance, not by one measured from the Expenses position
        expect(getHeaderTop()).toBe(-20);
    });

    it('shows the header when the new results replace a previous list that scrolled meanwhile', async () => {
        // Given Reports was picked while the Expenses results are still on screen, and that list scrolled on
        const rerender = await renderScrolledExpenses();
        await showPage(rerender, reports, expenses);
        scrollTo(2000);

        // When the Reports results arrive
        await showPage(rerender, reports);

        // Then the header is shown over them
        expect(getHeaderTop()).toBe(0);
    });
});

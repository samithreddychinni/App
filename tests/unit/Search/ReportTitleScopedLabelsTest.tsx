import {render, renderHook, screen} from '@testing-library/react-native';

import useSearchColumnWidths from '@components/Search/hooks/useSearchColumnWidths';
import SearchTableHeader from '@components/Search/SearchTableHeader';

import getSearchColumnContentToMeasure from '@libs/getSearchColumnContentToMeasure';
import {getSearchColumnTranslationKey} from '@libs/SearchUIUtils';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';

import {NavigationContainer} from '@react-navigation/native';
import React from 'react';

import type * as TestHelper from '../../utils/TestHelper';

// The default locale context translates every label to an empty string.
jest.mock('@hooks/useLocalize', () => {
    const {translateLocal, localeCompare} = jest.requireActual<typeof TestHelper>('../../utils/TestHelper');
    return () => ({translate: translateLocal, localeCompare});
});

// The header only renders on wide screens.
jest.mock('@hooks/useResponsiveLayout', () => () => ({
    isSmallScreenWidth: false,
    isMediumScreenWidth: false,
}));

// Text renders 10px per character, so a column's width follows its heading.
jest.mock('@libs/measureTextWidth', () => ({
    __esModule: true,
    default: (text: string) => text.length * 10,
    canMeasureText: () => true,
}));

const {EXPENSE, EXPENSE_REPORT, INVOICE, TASK, TRIP} = CONST.SEARCH.DATA_TYPES;
const {TITLE} = CONST.SEARCH.TABLE_COLUMNS;

beforeAll(async () => {
    await IntlStore.load('en');
});

describe('Report title column label in expense search', () => {
    it('is "Report title" only for expense search (Edit columns, Sort by, saved search, CSV current view)', () => {
        // Given the title column, which holds the report title on an expense row
        // When each search type asks for its label
        // Then only expense search says "Report title", and trip rooms keep their own name
        expect(getSearchColumnTranslationKey(TITLE, EXPENSE)).toBe('workspace.common.reportTitle');
        for (const type of [EXPENSE_REPORT, INVOICE, TASK, TRIP, undefined]) {
            expect(getSearchColumnTranslationKey(TITLE, type)).toBe('common.title');
        }
        expect(getSearchColumnTranslationKey(TITLE, TRIP, true)).toBe('search.trip.tripName');
    });

    it.each([
        [EXPENSE, 'Report title'],
        [INVOICE, 'Title'],
        [EXPENSE_REPORT, 'Title'],
    ])('heads the title column of a %s search with "%s"', (type, label) => {
        // Given a search table that shows the title column
        // When its header renders
        render(
            <NavigationContainer>
                <SearchTableHeader
                    type={type}
                    columns={[TITLE]}
                    canSelectMultiple={false}
                    onSortPress={() => {}}
                    shouldShowSorting={false}
                    shouldShowYear={false}
                    isAmountColumnWide={false}
                    isTaxAmountColumnWide={false}
                />
            </NavigationContainer>,
        );

        // Then the heading matches the search type
        expect(screen.getByText(label)).toBeOnTheScreen();
    });

    it('keeps the expense title column wide enough for its longer heading', () => {
        // Given a title column with no content, so only its heading sets its minimum width
        const renderTitleWidth = (type: typeof EXPENSE | typeof INVOICE) =>
            renderHook(() =>
                useSearchColumnWidths({
                    type,
                    columns: [TITLE, CONST.SEARCH.TABLE_COLUMNS.MERCHANT],
                    data: [],
                    getColumnContent: getSearchColumnContentToMeasure,
                    tableWidth: 1200,
                    isEnabled: true,
                    isColumnResizingEnabled: false,
                    storedTableColumnWidths: undefined,
                }),
            ).result.current.columnWidths[TITLE]?.minWidth ?? 0;

        // When it's sized for an expense search and for an invoice search
        // Then the expense column reserves more room, for "Report title" rather than "Title"
        expect(renderTitleWidth(EXPENSE)).toBeGreaterThan(renderTitleWidth(INVOICE));
    });
});

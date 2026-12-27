import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import DatePickerModal from '@components/DatePicker/DatePickerModal';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import DateCell from '@components/Search/SearchList/ListItem/DateCell';
import EditableDateCell from '@components/Search/SearchList/ListItem/EditableDateCell';

import useResponsiveLayout from '@hooks/useResponsiveLayout';

import variables from '@styles/variables';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import type {ViewProps} from 'react-native';

import React from 'react';
import {StyleSheet, View} from 'react-native';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@libs/Navigation/Navigation');

jest.mock('@components/DatePicker/DatePickerModal', () => jest.fn(() => null));
jest.mock('@hooks/useWindowDimensions', () => jest.fn(() => ({windowWidth: 1600, windowHeight: 500})));
jest.mock('@hooks/useResponsiveLayout', () => jest.fn());
const mockedUseResponsiveLayout = jest.mocked(useResponsiveLayout);

// A date in a past year so the cell uses the "MMM d, yyyy" format, whose MMM token is localized.
const PAST_YEAR_DATE = '2024-11-07';

function renderDateCell() {
    return render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
            <DateCell
                date={PAST_YEAR_DATE}
                showTooltip={false}
                isLargeScreenWidth
            />
        </ComposeProviders>,
    );
}

function renderEditableDateCell(canEdit?: boolean) {
    return render(
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider]}>
            <EditableDateCell
                date={PAST_YEAR_DATE}
                showTooltip={false}
                isLargeScreenWidth
                canEdit={canEdit}
            />
        </ComposeProviders>,
    );
}

/** Returns true when a rendered view has the padding of the inline edit box. */
function hasEditBox() {
    return screen.UNSAFE_queryAllByType(View).some(({props}: {props: ViewProps}) => StyleSheet.flatten(props.style)?.padding === variables.editableCellPadding);
}

async function setPreferredLocale(locale: typeof CONST.LOCALES.EN | typeof CONST.LOCALES.EL) {
    await act(async () => {
        await Onyx.set(ONYXKEYS.NVP_PREFERRED_LOCALE, locale);
    });
    await waitForBatchedUpdatesWithAct();
}

describe('DateCell', () => {
    beforeAll(() =>
        Onyx.init({
            keys: ONYXKEYS,
            evictableKeys: [ONYXKEYS.COLLECTION.REPORT_ACTIONS],
        }),
    );

    beforeEach(() => {
        mockedUseResponsiveLayout.mockReturnValue({
            isLargeScreenWidth: true,
            shouldUseNarrowLayout: false,
            isSmallScreenWidth: false,
            isMediumScreenWidth: false,
            isExtraSmallScreenWidth: false,
            isExtraSmallScreenHeight: false,
            isExtraLargeScreenWidth: true,
            isSmallScreen: false,
            isInNarrowPaneModal: false,
            onboardingIsMediumOrLargerScreenWidth: true,
            isInLandscapeMode: false,
        });
    });

    afterEach(async () => {
        await act(async () => {
            await Onyx.clear();
        });
        jest.clearAllMocks();
    });

    it('re-renders the month name in the new language when the user switches locale', async () => {
        await setPreferredLocale(CONST.LOCALES.EN);
        renderDateCell();
        await waitForBatchedUpdatesWithAct();

        expect(screen.getByText('Nov 7, 2024')).toBeOnTheScreen();

        await setPreferredLocale(CONST.LOCALES.EL);

        // The cell stays mounted and its `date` prop never changes, so the language has to be a real input of the
        // formatted date for this to update. Greek also writes the day before the month.
        expect(screen.getByText('7 Νοε 2024')).toBeOnTheScreen();
        expect(screen.queryByText('Nov 7, 2024')).not.toBeOnTheScreen();
    });

    it('shows the date without the edit box, so that it aligns with a header that has no edit padding', async () => {
        // Given a date cell on a wide screen
        renderDateCell();

        // When the cell renders
        await waitForBatchedUpdatesWithAct();

        // Then the date shows without the padded edit box
        expect(screen.getByText('Nov 7, 2024')).toBeOnTheScreen();
        expect(hasEditBox()).toBe(false);
    });

    it.each([undefined, false, true])('draws the edit box in an editable date cell (canEdit: %s)', async (canEdit) => {
        // Given an editable date cell on a wide screen. Its column header has the same padding as the edit box.
        renderEditableDateCell(canEdit);

        // When the cell renders
        await waitForBatchedUpdatesWithAct();

        // Then the edit box shows, also while edits are not allowed, so that the date stays aligned with the header
        expect(screen.getByText('Nov 7, 2024')).toBeOnTheScreen();
        expect(hasEditBox()).toBe(true);
    });

    it('limits the calendar to the free space above the cell', async () => {
        // Given an editable date cell in a 500px window, with more room above it than below it but not enough for six week rows
        jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((callback) => callback(100, 300, 120, 30));
        renderEditableDateCell(true);
        await waitForBatchedUpdatesWithAct();

        // When the user starts to edit the date
        const editButton = screen.getByLabelText('Edit');
        fireEvent(editButton, 'focus');
        fireEvent.press(editButton);

        // Then the calendar opens above the cell and gets the height that is free there, so it can't cover the cell
        await waitFor(() =>
            expect(jest.mocked(DatePickerModal).mock.lastCall?.[0]).toMatchObject({
                isVisible: true,
                anchorPosition: {vertical: 300 - CONST.MODAL.POPOVER_MENU_PADDING},
                anchorAlignment: {vertical: CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.BOTTOM},
                calendarMaxHeight: 300 - 2 * CONST.MODAL.POPOVER_MENU_PADDING,
            }),
        );
    });
});

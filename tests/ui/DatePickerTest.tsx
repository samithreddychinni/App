// cspell:ignore Donnerstag Januar
import {fireEvent, render, screen} from '@testing-library/react-native';

import DatePicker from '@components/DatePicker';
import PopoverWithMeasuredContent from '@components/PopoverWithMeasuredContent';
import ScrollView from '@components/ScrollView';

import useLocalize from '@hooks/useLocalize';

import DateUtils from '@libs/DateUtils';

import CONST from '@src/CONST';

import type {PropsWithChildren} from 'react';

import {de} from 'date-fns/locale/de';
import {ja} from 'date-fns/locale/ja';
import React from 'react';
import {View} from 'react-native';

import createMock from '../utils/createMock';

// useAutoFocusInput reads the navigator. Stub it so the picker renders without one.
jest.mock('@hooks/useAutoFocusInput', () => jest.fn(() => ({inputCallbackRef: jest.fn(), cancelAutoFocus: jest.fn()})));
jest.mock('@components/PopoverWithMeasuredContent', () => jest.fn(({isVisible, children}: PropsWithChildren<{isVisible: boolean}>) => (isVisible ? children : null)));
jest.mock('@components/DatePicker/CalendarPicker/MonthPickerModal', () => jest.fn(() => null));
jest.mock('@components/DatePicker/CalendarPicker/YearPickerModal', () => jest.fn(() => null));
jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (key: string, ...params: string[]) => [key, ...params].join('|')})));

jest.mock('@hooks/useWindowDimensions', () => jest.fn(() => ({windowWidth: 1600, windowHeight: 700})));
jest.mock('@hooks/useResponsiveLayout', () => jest.fn(() => ({isSmallScreenWidth: false})));

const LABEL = 'Date';

function openCalendar() {
    fireEvent.press(screen.getByLabelText(LABEL));
}

function mockFieldPosition(y: number) {
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((callback) => callback(100, y, 400, 52));
}

function getCalendarPopoverProps() {
    return jest.mocked(PopoverWithMeasuredContent).mock.lastCall?.[0];
}

describe('DatePicker', () => {
    afterEach(() => {
        jest.restoreAllMocks();
        jest.mocked(useLocalize).mockClear();
    });

    it('selects no day when an empty field opens the calendar', () => {
        // Given an empty date field
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value=""
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then today is shown but not selected, because the field has no date yet
        expect(screen.getByLabelText(`common.todayDateLabel|${DateUtils.formatToLongDateWithWeekday(new Date(), undefined)}`)).not.toBeSelected();
    });

    it('opens an empty field on the month of its defaultValue without selecting it', () => {
        // Given an empty field with a defaultValue of March 10, 2020, as a caller that renders DatePicker directly can pass
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value=""
                defaultValue="2020-03-10"
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then it shows March 2020 with March 10 not selected, because the default only says where to start
        expect(screen.getByLabelText('Tuesday, March 10, 2020')).not.toBeSelected();
    });

    it('selects the date of the field', () => {
        // Given a field with March 10, 2020
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value="2020-03-10"
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then March 10 is selected, so the user sees the date the field holds
        expect(screen.getByLabelText('Tuesday, March 10, 2020')).toBeSelected();
    });

    it('leaves room for six week rows above the field and keeps the top edge in place', () => {
        // Given a date field near the bottom of a 700px window
        mockFieldPosition(420);
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value="2026-12-22"
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then its top edge is six week rows and 8px above the field, so changing the month doesn't move the month and year controls
        expect(getCalendarPopoverProps()).toMatchObject({
            anchorPosition: {vertical: 412 - CONST.POPOVER_DATE_MAX_HEIGHT},
            anchorAlignment: {vertical: CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.TOP},
            shouldSwitchPositionIfOverflow: false,
        });
    });

    it('limits the calendar to the free space when neither side fits it', () => {
        // Given a date field in the middle of a 700px window, with more room below it than above it
        mockFieldPosition(320);
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value="2026-12-22"
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then it gets the 312px between the field and the window edge and scrolls, instead of moving over the field
        expect(screen.UNSAFE_getByType(ScrollView).props).toMatchObject({style: {maxHeight: 312}});
    });

    it.each([
        ['with room for a sixth week row', 245, 305],
        ['with more room below than above, even if a sixth week row does not fit', 260, 320],
    ])('opens the calendar below the field %s', (description, fieldTop, calendarTop) => {
        // Given a date field with more room below it than above it
        mockFieldPosition(fieldTop);
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value="2026-12-22"
            />,
        );

        // When the user opens the calendar
        openCalendar();

        // Then its top edge is 8px below the field
        expect(getCalendarPopoverProps()).toMatchObject({
            anchorPosition: {vertical: calendarTop},
            anchorAlignment: {vertical: CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.TOP},
        });
    });

    it.each([
        ['German', de, 'Donnerstag, 22. Januar 2026'],
        ['Japanese', ja, '2026年1月22日木曜日'],
    ])('announces the selected day in the order used by %s', (languageName, locale, expected) => {
        // Given a German or Japanese calendar whose selected day is January 22
        jest.mocked(useLocalize).mockReturnValue(
            createMock<ReturnType<typeof useLocalize>>({
                translate: jest.fn(),
                dateFnsLocale: locale,
            }),
        );
        render(
            <DatePicker
                inputID="date"
                label={LABEL}
                value="2026-01-22"
            />,
        );

        // When the user opens the date field's calendar
        openCalendar();

        // Then its accessible name follows the locale's weekday/date order rather than only translating words
        expect(screen.getByLabelText(expected)).toBeSelected();
    });
});

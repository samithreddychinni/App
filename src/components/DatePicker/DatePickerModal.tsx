import PopoverWithMeasuredContent from '@components/PopoverWithMeasuredContent';
import ScrollView from '@components/ScrollView';

import useBottomSafeSafeAreaPaddingStyle from '@hooks/useBottomSafeSafeAreaPaddingStyle';
import useResponsiveLayout from '@hooks/useResponsiveLayout';
import useThemeStyles from '@hooks/useThemeStyles';

import DateUtils from '@libs/DateUtils';

import {setDraftValues} from '@userActions/FormActions';

import CONST from '@src/CONST';

import type {ComponentRef} from 'react';
import type {View} from 'react-native';

import {format} from 'date-fns';
import React, {useEffect, useRef, useState} from 'react';

import type {DatePickerProps} from './types';

import CalendarPicker from './CalendarPicker';

const DEFAULT_ANCHOR_ORIGIN = {
    horizontal: CONST.MODAL.ANCHOR_ORIGIN_HORIZONTAL.RIGHT,
    vertical: CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.TOP,
};

function DatePickerModal({
    value,
    defaultValue,
    inputID,
    minDate,
    maxDate,
    isDateSelectable,
    onInputChange,
    onTouched,
    shouldSaveDraft = false,
    formID,
    isVisible,
    onClose,
    anchorPosition,
    anchorAlignment = DEFAULT_ANCHOR_ORIGIN,
    onSelected,
    shouldCloseWhenBrowserNavigationChanged = false,
    forwardedFSClass,
    shouldEnableMonthYearBackdropInNarrowPane = false,
    calendarMaxHeight = CONST.POPOVER_DATE_MAX_HEIGHT,
    windowMargin,
    shouldSwitchPositionIfOverflow = true,
}: DatePickerProps) {
    const [selectedDate, setSelectedDate] = useState(value);
    const anchorRef = useRef<ComponentRef<typeof View>>(null);
    const styles = useThemeStyles();

    // We need to use isSmallScreenWidth instead of shouldUseNarrowLayout to distinguish RHL and narrow layout
    // eslint-disable-next-line rulesdir/prefer-shouldUseNarrowLayout-instead-of-isSmallScreenWidth
    const {isSmallScreenWidth} = useResponsiveLayout();

    useEffect(() => {
        if (shouldSaveDraft && formID) {
            setDraftValues(formID, {[inputID]: selectedDate});
        }
        if (selectedDate !== value) {
            setSelectedDate(value);
        }
    }, [formID, inputID, selectedDate, shouldSaveDraft, value]);

    const handleDateSelection = (date: Date) => {
        const newValue = format(date, CONST.DATE.FNS_FORMAT_STRING);
        onSelected?.(newValue);
        onTouched?.();
        onInputChange?.(newValue);
        setSelectedDate(newValue);
    };

    // Pass the CalendarPicker's existing bottom padding (pb4) as the base style so the safe-area padding is
    // added on top of it instead of overriding it (containerStyle is applied after pb4 in CalendarPicker).
    // The modal doesn't render an offline indicator inside it, so disable the offline-indicator padding —
    // otherwise it reserves extra bottom space whenever the user is offline.
    // Only the narrow layout docks the calendar to the bottom of the screen, so a wide layout doesn't use it.
    const bottomSafeAreaPaddingStyle = useBottomSafeSafeAreaPaddingStyle({addBottomSafeAreaPadding: true, addOfflineIndicatorBottomSafeAreaPadding: false, style: styles.pb4});

    // A month has five or six week rows. Above the anchor, leave room for six and keep the top edge in place, so the month and year controls don't move.
    const isAboveAnchor = anchorAlignment.vertical === CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.BOTTOM;
    const calendarTop = isAboveAnchor ? anchorPosition.vertical - calendarMaxHeight : anchorPosition.vertical;

    const calendar = (
        <CalendarPicker
            minDate={minDate}
            maxDate={maxDate}
            isDateSelectable={isDateSelectable}
            value={DateUtils.parseCalendarDate(selectedDate)}
            defaultMonth={DateUtils.parseCalendarDate(defaultValue)}
            onSelected={handleDateSelection}
            containerStyle={isSmallScreenWidth ? bottomSafeAreaPaddingStyle : undefined}
            shouldEnableMonthYearBackdropInNarrowPane={shouldEnableMonthYearBackdropInNarrowPane}
        />
    );

    return (
        <PopoverWithMeasuredContent
            anchorRef={anchorRef}
            isVisible={isVisible}
            onClose={onClose}
            anchorPosition={{...anchorPosition, vertical: calendarTop}}
            popoverDimensions={{height: calendarMaxHeight, width: CONST.POPOVER_DATE_WIDTH}}
            windowMargin={windowMargin}
            shouldCloseWhenBrowserNavigationChanged={shouldCloseWhenBrowserNavigationChanged}
            innerContainerStyle={isSmallScreenWidth ? styles.w100 : {width: CONST.POPOVER_DATE_WIDTH}}
            anchorAlignment={{...anchorAlignment, vertical: CONST.MODAL.ANCHOR_ORIGIN_VERTICAL.TOP}}
            restoreFocusType={CONST.MODAL.RESTORE_FOCUS_TYPE.DELETE}
            shouldSwitchPositionIfOverflow={shouldSwitchPositionIfOverflow}
            shouldReturnFocus={false}
            shouldSkipRemeasurement
            forwardedFSClass={forwardedFSClass}
            shouldDisplayBelowModals
            enableEdgeToEdgeBottomSafeAreaPadding
        >
            {isSmallScreenWidth ? calendar : <ScrollView style={{maxHeight: calendarMaxHeight}}>{calendar}</ScrollView>}
        </PopoverWithMeasuredContent>
    );
}

export default DatePickerModal;

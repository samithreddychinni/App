import Text from '@components/Text';

import useThemeStyles from '@hooks/useThemeStyles';

import type {ForwardedFSClassProps} from '@libs/Fullstory/types';
import {COPYABLE_TEXT_DATA_SET} from '@libs/SelectionScraper';

import type {StyleProp, TextStyle} from 'react-native';

import React from 'react';
// eslint-disable-next-line no-restricted-imports
import {Text as RNText} from 'react-native';

type DisplayNamesWithoutTooltipProps = ForwardedFSClassProps & {
    /** The full title of the DisplayNames component (not split up) */
    fullTitle?: string;

    /** Arbitrary styles of the displayName text */
    textStyles?: StyleProp<TextStyle>;

    numberOfLines?: number;

    /** Additional Text component to render after the displayNames */
    renderAdditionalText?: () => React.ReactNode;

    /** Overrides the text read by screen readers. */
    accessibilityLabel?: string;

    /** Whether this display name should be directly selectable inside pressable rows */
    isSelectable?: boolean;
};

function DisplayNamesWithoutTooltip({
    textStyles = [],
    numberOfLines = 1,
    fullTitle = '',
    renderAdditionalText,
    forwardedFSClass,
    accessibilityLabel,
    isSelectable = false,
}: DisplayNamesWithoutTooltipProps) {
    const styles = useThemeStyles();
    return (
        <Text
            accessibilityLabel={accessibilityLabel}
            style={[textStyles, numberOfLines === 1 ? styles.pre : styles.preWrap]}
            numberOfLines={numberOfLines}
            fsClass={forwardedFSClass}
            selectable={isSelectable}
            dataSet={isSelectable ? COPYABLE_TEXT_DATA_SET : undefined}
        >
            {/* Give the title its own host element so browser translation replacing its text node cannot break removal or leave stale text. */}
            <RNText>{fullTitle}</RNText>
            {renderAdditionalText?.()}
        </Text>
    );
}

export default DisplayNamesWithoutTooltip;

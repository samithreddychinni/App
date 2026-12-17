import type {GestureResponderEvent} from 'react-native';

import React from 'react';
import {Linking} from 'react-native';

import type {AnchorForCommentsOnlyProps} from './types';

import BaseAnchorForCommentsOnly from './BaseAnchorForCommentsOnly';

function AnchorForCommentsOnly({onPress, href = '', ...props}: AnchorForCommentsOnlyProps) {
    const onLinkPress = (event?: GestureResponderEvent) => {
        if (onPress) {
            onPress(event);
        } else {
            Linking.openURL(href);
        }
    };

    return (
        <BaseAnchorForCommentsOnly
            {...props}
            href={href}
            onPress={onLinkPress}
        />
    );
}

export default AnchorForCommentsOnly;

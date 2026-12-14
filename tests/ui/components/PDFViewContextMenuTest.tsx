import {fireEvent, render, screen} from '@testing-library/react-native';

import type {PDFViewProps} from '@components/PDFView/types';
import type {PopoverMenuItem} from '@components/PopoverMenu';

import openExternalLink from '@libs/openExternalLink';

import type {ComponentType, ReactNode} from 'react';

import React from 'react';

const mockOpenExternalLink = jest.mocked(openExternalLink);

jest.mock('react-fast-pdf', () => ({
    PDFPreviewer: () => null,
}));

jest.mock('@components/PDFView/PDFPasswordForm', () => () => null);

jest.mock('@components/PDFView/focusPDFScrollerWhenReady', () => jest.fn(() => () => {}));

jest.mock('@userActions/CanvasSize', () => ({
    retrieveMaxCanvasArea: jest.fn(),
    retrieveMaxCanvasHeight: jest.fn(),
    retrieveMaxCanvasWidth: jest.fn(),
}));

jest.mock('@libs/Browser', () => ({
    ...jest.requireActual<typeof import('@libs/Browser')>('@libs/Browser'),
    isMobile: () => false,
}));

jest.mock('@libs/openExternalLink', () => ({
    __esModule: true,
    default: jest.fn(),
}));

jest.mock('@hooks/useLocalize', () => ({
    __esModule: true,
    default: () => ({translate: (key: string) => key}),
}));

jest.mock('@hooks/useLazyAsset', () => ({
    useMemoizedLazyExpensifyIcons: () => ({NewWindow: 'NewWindowIcon'}),
}));

jest.mock('@hooks/useIsFSLabelMasked', () => ({
    __esModule: true,
    default: () => false,
}));

jest.mock('@components/PressableWithSecondaryInteraction', () => {
    const {View} = jest.requireActual<typeof import('react-native')>('react-native');
    return {
        __esModule: true,
        default: ({children, onSecondaryInteraction}: {children: ReactNode; onSecondaryInteraction?: (event: {nativeEvent: {pageX: number; pageY: number}}) => void}) => (
            <View
                testID="pdf-secondary-interaction"
                onTouchStart={() => onSecondaryInteraction?.({nativeEvent: {pageX: 120, pageY: 240}})}
            >
                {children}
            </View>
        ),
    };
});

jest.mock('@components/PopoverMenu', () => {
    const {Pressable, Text, View} = jest.requireActual<typeof import('react-native')>('react-native');
    return {
        __esModule: true,
        default: ({isVisible, menuItems, anchorPosition}: {isVisible: boolean; menuItems: PopoverMenuItem[]; anchorPosition: {horizontal: number; vertical: number}}) =>
            isVisible ? (
                <View testID={`popover-${anchorPosition.horizontal}-${anchorPosition.vertical}`}>
                    {menuItems.map((item) => (
                        <Pressable
                            key={item.text}
                            onPress={() => item.onSelected?.()}
                        >
                            <Text>{item.text}</Text>
                        </Pressable>
                    ))}
                </View>
            ) : null,
    };
});

// jest-expo resolves the native variant first, and this test covers the web implementation
const {default: PDFView} = jest.requireActual<{default: ComponentType<PDFViewProps>}>('@components/PDFView/index.tsx');

const SOURCE_URL = 'https://www.expensify.com/chat-attachments/123/receipt.pdf?encryptedAuthToken=token123';

describe('PDFView web right-click context menu', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('opens a context menu with Open in new tab on secondary interaction in the attachment modal', () => {
        render(
            <PDFView
                sourceURL={SOURCE_URL}
                fileName="receipt.pdf"
                isUsedInAttachmentModal
                onLoadComplete={jest.fn()}
            />,
        );

        expect(screen.queryByText('common.openInNewTab')).toBeNull();

        fireEvent(screen.getByTestId('pdf-secondary-interaction'), 'touchStart');

        expect(screen.getByTestId('popover-120-240')).toBeTruthy();
        fireEvent.press(screen.getByText('common.openInNewTab'));
        expect(mockOpenExternalLink).toHaveBeenCalledWith(SOURCE_URL);
    });

    it('does not attach the Open in new tab context menu when used as a chat attachment', () => {
        render(
            <PDFView
                sourceURL={SOURCE_URL}
                fileName="receipt.pdf"
                isUsedInAttachmentModal
                isUsedAsChatAttachment
                onLoadComplete={jest.fn()}
            />,
        );

        expect(screen.queryByTestId('pdf-secondary-interaction')).toBeNull();
    });
});

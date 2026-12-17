import {render} from '@testing-library/react-native';

import PopoverWithoutOverlay from '@components/PopoverWithoutOverlay';

import type {ComponentProps} from 'react';

import React from 'react';
import {View} from 'react-native';

jest.mock('@components/PopoverProvider', () => ({usePopoverActions: () => ({onOpen: jest.fn(), close: jest.fn()})}));
jest.mock('@hooks/useWindowDimensions', () => () => ({windowWidth: 1200, windowHeight: 800}));
jest.mock('@hooks/useHasVerticalBar', () => () => false);
jest.mock('@hooks/useSafeAreaInsets', () => () => ({top: 0, bottom: 0, left: 0, right: 0}));

type PopoverProps = ComponentProps<typeof PopoverWithoutOverlay>;

function renderPopover(isVisible: boolean, onModalHide: () => void) {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    const props = {isVisible, onModalHide, onClose: () => {}, anchorRef: {current: null}, withoutOverlayRef: {current: null}} as unknown as PopoverProps;
    return (
        <PopoverWithoutOverlay {...props}>
            <View />
        </PopoverWithoutOverlay>
    );
}

describe('PopoverWithoutOverlay', () => {
    it('does not report a hide when it mounts hidden', () => {
        // Given the shared context menu switching from the overlay popover to this one while it is still closed
        const onModalHide = jest.fn();

        // When this popover mounts with isVisible false
        render(renderPopover(false, onModalHide));

        // Then it was never shown, so nothing is hidden and the menu state that was just set stays intact
        expect(onModalHide).not.toHaveBeenCalled();
    });

    it('reports a hide when it goes from visible to hidden', () => {
        // Given an open popover
        const onModalHide = jest.fn();
        const {rerender} = render(renderPopover(true, onModalHide));

        // When it closes
        rerender(renderPopover(false, onModalHide));

        // Then the hide callback still runs once
        expect(onModalHide).toHaveBeenCalledTimes(1);
    });
});

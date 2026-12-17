import {render} from '@testing-library/react-native';

import MenuItem from '@components/MenuItem';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import EducationalTooltip from '@components/Tooltip/EducationalTooltip';

import React from 'react';

jest.mock('@components/Tooltip/EducationalTooltip', () => jest.fn(({children}: {children: React.ReactNode}) => children));

describe('MenuItem tooltipMaxWidth', () => {
    beforeEach(() => {
        jest.mocked(EducationalTooltip).mockClear();
    });

    it('forwards tooltipMaxWidth to EducationalTooltip as maxWidth', () => {
        // Given a MenuItem with shouldRenderTooltip and tooltipMaxWidth
        // When MenuItem renders
        render(
            <OnyxListItemProvider>
                <MenuItem
                    title="Connections"
                    shouldRenderTooltip
                    tooltipMaxWidth={236}
                    onPress={jest.fn()}
                />
            </OnyxListItemProvider>,
        );

        // Then EducationalTooltip receives the forwarded maxWidth
        expect(EducationalTooltip).toHaveBeenCalled();
        const tooltipProps = jest.mocked(EducationalTooltip).mock.calls[0]?.[0];
        expect(tooltipProps?.maxWidth).toBe(236);
    });
});

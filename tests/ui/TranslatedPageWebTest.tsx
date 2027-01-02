/** Verifies that display names and links survive browser translation replacing text nodes in a real DOM. */
/* eslint-disable testing-library/no-unnecessary-act -- These tests render a React DOM root directly. */
import type DisplayNamesWithoutTooltipComponent from '@components/DisplayNames/DisplayNamesWithoutTooltip';
import type DisplayNamesWithToolTipComponent from '@components/DisplayNames/DisplayNamesWithTooltip';
import type AnchorRendererComponent from '@components/HTMLEngineProvider/HTMLRenderers/AnchorRenderer';

import type {CustomRendererProps, TPhrasing, TText} from '@native-html/render';

import React, {act} from 'react';
import {createRoot} from 'react-dom/client';
import * as Reanimated from 'react-native-reanimated';

import createMock from '../utils/createMock';

// Reload components with the web adapter and the same React instance.
jest.resetModules();
jest.doMock('react', () => React);
jest.doMock('react-native-reanimated', () => Reanimated);
jest.mock('react-native', () => jest.requireActual<Record<string, unknown>>('react-native-web'));
jest.mock('@libs/ReportUtils', () => ({formatReportLastMessageText: (text: string) => text}));
jest.mock('@components/Tooltip', () => ({__esModule: true, default: ({children}: {children: React.ReactNode}) => children}));
jest.mock('@components/UserDetailsTooltip', () => ({__esModule: true, default: ({children}: {children: React.ReactNode}) => children}));
jest.mock('@components/OnyxListItemProvider', () => ({useSession: () => undefined}));
jest.mock('@components/AnchorForAttachmentsOnly', () => ({__esModule: true, default: () => null}));
jest.mock('@components/AnchorForCommentsOnly', () => ({
    __esModule: true,
    default: ({children, href}: {children: React.ReactNode; href: string}) => <a href={href}>{children}</a>,
}));
jest.mock('@components/TextLink', () => ({__esModule: true, default: ({children}: {children: React.ReactNode}) => <span>{children}</span>}));
jest.mock('@hooks/useEnvironment', () => () => ({environmentURL: ''}));
jest.mock('@hooks/useHover', () => () => ({hovered: false, bind: {}}));
jest.mock('@libs/actions/Link', () => ({getInternalNewExpensifyPath: () => '', getInternalExpensifyPath: () => '', openLink: jest.fn()}));
jest.mock('@components/HTMLEngineProvider/htmlEngineUtils', () => ({
    isChildOfComment: () => true,
    isChildOfTaskTitle: () => false,
    isDeletedNode: () => false,
    isChildOfRBR: () => false,
    isChildOfLabelText: () => false,
    isChildOfMutedTextLabel: () => false,
    isChildOfMutedTextXS: () => false,
    isChildOfMutedTextMicro: () => false,
    isChildOfAlertText: () => false,
}));

const DisplayNamesWithToolTip = jest.requireActual<{default: typeof DisplayNamesWithToolTipComponent}>('@components/DisplayNames/DisplayNamesWithTooltip').default;
const DisplayNamesWithoutTooltip = jest.requireActual<{default: typeof DisplayNamesWithoutTooltipComponent}>('@components/DisplayNames/DisplayNamesWithoutTooltip').default;
const AnchorRenderer = jest.requireActual<{default: typeof AnchorRendererComponent}>('@components/HTMLEngineProvider/HTMLRenderers/AnchorRenderer').default;

/** Replaces every text node with nested <font> elements, like Chrome page translation does. */
function translatePage(container: HTMLElement) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes: Node[] = [];
    while (walker.nextNode()) {
        textNodes.push(walker.currentNode);
    }
    for (const textNode of textNodes) {
        const outer = document.createElement('font');
        const inner = document.createElement('font');
        inner.textContent = textNode.nodeValue;
        outer.appendChild(inner);
        textNode.parentNode?.replaceChild(outer, textNode);
    }
}

describe('Translated page', () => {
    let container: HTMLDivElement;
    let root: ReturnType<typeof createRoot>;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
    });

    const renderRoom = (name: string) =>
        act(() =>
            root.render(
                <DisplayNamesWithToolTip
                    shouldUseFullTitle
                    fullTitle={name}
                    numberOfLines={1}
                />,
            ),
        );
    const renderPerson = (name: string) =>
        act(() =>
            root.render(
                <DisplayNamesWithToolTip
                    fullTitle={name}
                    displayNamesWithTooltips={[{displayName: name, accountID: 1, login: 'person@example.com', avatar: '', pronouns: ''}]}
                    numberOfLines={1}
                />,
            ),
        );
    const renderLink = (tnode: unknown) => act(() => root.render(<AnchorRenderer {...createMock<CustomRendererProps<TPhrasing | TText>>({tnode: tnode as TText})} />));
    const link = {attributes: {href: 'https://example.com'}, tagName: 'a', children: [], classes: [], parent: null};

    it('shows the new name when a room row changes to another room', () => {
        renderRoom('#marketing');
        translatePage(container);

        renderRoom('#finance');

        expect(container.textContent).toBe('#finance');
    });

    it('shows the person when a room row changes to a DM', () => {
        renderRoom('#marketing');
        translatePage(container);

        renderPerson('Jane');

        expect(container.textContent).toBe('Jane');
    });

    it('updates DisplayNamesWithoutTooltip without duplicating box styles onto the inner span', () => {
        act(() =>
            root.render(
                <DisplayNamesWithoutTooltip
                    fullTitle="#marketing"
                    textStyles={{flex: 1, minHeight: 20, marginTop: 4}}
                />,
            ),
        );
        const inner = container.firstElementChild?.firstElementChild;
        expect(inner?.tagName).toBe('SPAN');
        if (inner) {
            const style = window.getComputedStyle(inner);
            expect(style.marginTop).not.toBe('4px');
            expect(style.minHeight).not.toBe('20px');
        }
        translatePage(container);

        act(() =>
            root.render(
                <DisplayNamesWithoutTooltip
                    fullTitle="#finance"
                    textStyles={{flex: 1, minHeight: 20, marginTop: 4}}
                />,
            ),
        );

        expect(container.textContent).toBe('#finance');
    });

    it('shows the new text of an edited link', () => {
        renderLink({...link, type: 'text', data: 'draft report'});
        translatePage(container);

        renderLink({...link, type: 'text', data: 'final report'});

        expect(container.textContent).toBe('final report');
    });

    it('does not crash when an edit adds formatting inside a link', () => {
        renderLink({...link, type: 'text', data: 'final report'});
        translatePage(container);

        renderLink({...link, type: 'phrasing', children: []});

        expect(container.querySelector('a')?.textContent).toBe('');
    });
});

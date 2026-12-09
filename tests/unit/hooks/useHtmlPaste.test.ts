import {act, renderHook} from '@testing-library/react-native';

import useHtmlPaste from '@hooks/useHtmlPaste';

import type {ComponentRef, RefObject} from 'react';
import type {TextInput} from 'react-native';

import createMock from '../../utils/createMock';

jest.mock('@src/hooks/useHtmlPaste', (): typeof useHtmlPaste => {
    return jest.requireActual('@hooks/useHtmlPaste/index.ts');
});

const originalRangeGeometryDescriptor = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
let didInstallRangeGeometry = false;

beforeAll(() => {
    if (typeof Range.prototype.getBoundingClientRect === 'function') {
        return;
    }

    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
        configurable: true,
        writable: true,
        value: (): DOMRect => ({
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            right: 0,
            bottom: 0,
            x: 0,
            y: 0,
            toJSON: () => {},
        }),
    });
    didInstallRangeGeometry = true;
});

afterAll(() => {
    if (!didInstallRangeGeometry) {
        return;
    }

    if (originalRangeGeometryDescriptor) {
        Object.defineProperty(Range.prototype, 'getBoundingClientRect', originalRangeGeometryDescriptor);
    } else {
        Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
    }
});

describe('useHtmlPaste composer paste', () => {
    let textInputRef: RefObject<(HTMLDivElement & Pick<ComponentRef<typeof TextInput>, 'isFocused'>) | null>;
    let textInputElement: HTMLDivElement;

    const createPasteEvent = (text: string, html = ''): ClipboardEvent => {
        const clipboardData = createMock<DataTransfer>({
            getData: (type: string) => {
                if (type === 'text/html') {
                    return html;
                }
                return type === 'text/plain' ? text : '';
            },
            types: html ? ['text/html', 'text/plain'] : ['text/plain'],
        });
        return Object.assign(new Event('paste', {bubbles: true, cancelable: true}), {clipboardData});
    };

    const pasteIntoComposer = async (text: string, html = '') => {
        renderHook(() => useHtmlPaste(textInputRef, undefined, true));
        const event = createPasteEvent(text, html);
        await act(async () => {
            document.dispatchEvent(event);
        });
    };

    beforeEach(() => {
        textInputElement = document.createElement('div');
        textInputElement.setAttribute('contenteditable', 'true');
        textInputElement.textContent = '';
        document.body.appendChild(textInputElement);
        textInputRef = {current: Object.assign(textInputElement, {isFocused: () => true})};

        const range = document.createRange();
        range.selectNodeContents(textInputElement);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
    });

    afterEach(() => {
        textInputElement.remove();
    });

    it('pastes valid HTML as Markdown with the message line break', async () => {
        // Given the clipboard has a mashed plain flavor and HTML that wraps each message
        const plainText = 'first message second message';
        const html = '<div>first message</div><div>second message</div>';

        // When the composer handles the paste, it prefers HTML that converts to real content
        await pasteIntoComposer(plainText, html);

        // Then the message boundary survives, instead of the mashed plain flavor
        expect(textInputElement.textContent).toBe('first message\nsecond message');
    });

    it('pastes text/plain when the HTML flavor is empty', async () => {
        // Given the HTML flavor is only whitespace, which used to hide a valid plain-text flavor
        // When the composer handles the paste
        await pasteIntoComposer('kept plain text', '   ');

        // Then the plain-text flavor is used instead of pasting nothing
        expect(textInputElement.textContent).toBe('kept plain text');
    });

    it('pastes text/plain when the HTML flavor is missing', async () => {
        // Given the clipboard has no text/html flavor for the composer to convert
        // When the composer handles the paste
        await pasteIntoComposer('plain only');

        // Then the plain text is pasted unchanged
        expect(textInputElement.textContent).toBe('plain only');
    });

    it('pastes text/plain for the native markdown input wrapper', async () => {
        // Given the HTML is the native markdown input wrapper, not the message the user copied
        // When the composer handles the paste
        await pasteIntoComposer('native markdown', '<p dir="ltr"><span>converted</span></p>');

        // Then the stored plain text is kept, because converting that wrapper would replace the markdown
        expect(textInputElement.textContent).toBe('native markdown');
    });

    it('normalizes newlines inside linked image alt text so pasted receipt HTML stays single-line', async () => {
        // Given receipt-style HTML with a linked image whose alt attribute contains a newline and heading marker
        const html = '<table><tbody><tr><td><a href="https://example.com"><img src="https://example.com/a.png" alt="Receipt\n# 123"></a></td></tr></tbody></table>';

        // When the composer handles the paste
        await pasteIntoComposer('Receipt # 123', html);

        // Then the alt newline is collapsed so the pasted markdown does not break heading parsing
        expect(textInputElement.textContent).toBe('[![Receipt # 123](https://example.com/a.png)](https://example.com)');
    });

    it('percent-encodes parentheses in linked image hrefs while leaving plain anchor hrefs untouched', async () => {
        // Given HTML with linked images whose anchor hrefs contain parentheses (including query params and nested parens) alongside a plain anchor with parentheses
        const html = [
            '<a href="https://e.com/a(b)"><img src="https://x.com/a.png?x=1" alt="x"></a>',
            '<a href="https://e.com/?u=(1)&amp;v=2"><img src="https://x.com/a.png?x=1" alt="x"></a>',
            '<a href="https://e.com/a(b(c)d)"><img src="https://x.com/a.png?x=1&amp;y=2" alt="x"></a>',
            '<a href="https://e.com/a(b)">plain</a>',
        ].join(' ');

        // When the composer handles the paste
        await pasteIntoComposer('x', html);

        // Then parentheses are percent-encoded only in hrefs of anchors containing images
        expect(textInputElement.textContent).toBe(
            [
                '[![x](https://x.com/a.png?x=1)](https://e.com/a%28b%29)',
                '[![x](https://x.com/a.png?x=1)](https://e.com/?u=%281%29&v=2)',
                '[![x](https://x.com/a.png?x=1&y=2)](https://e.com/a%28b%28c%29d%29)',
                '[plain](https://e.com/a(b))',
            ].join(' '),
        );
    });
});

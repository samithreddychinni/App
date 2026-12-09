import {buildAccountIDToNameMap} from '@hooks/useAccountIDToNameMap';
import useOnyx from '@hooks/useOnyx';
import {useAllPersonalDetails} from '@hooks/usePersonalDetails';

import resolveComposerPaste from '@libs/Clipboard/resolveComposerPaste';
import {isStandaloneURL, toMarkdownLink} from '@libs/MarkdownLinkHelpers';
import Parser from '@libs/Parser';
import {buildReportIDToNameMap} from '@libs/ReportIDToNameMapUtils';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import {Str} from 'expensify-common';
import {DomUtils, parseDocument} from 'htmlparser2';
import {useCallback, useEffect, useRef} from 'react';

import type UseHtmlPaste from './types';

const insertAtCaret = (target: HTMLElement, insertedText: string, maxLength: number) => {
    const currentText = target.textContent ?? '';

    let availableLength = maxLength - currentText.length;
    if (availableLength <= 0) {
        return;
    }

    let text = insertedText;

    const selection = window.getSelection();
    if (selection?.rangeCount) {
        const range = selection.getRangeAt(0);
        const selectedText = range.toString();
        availableLength -= selectedText.length;
        if (availableLength <= 0) {
            return;
        }
        text = text.slice(0, availableLength);
        range.deleteContents();

        const node = document.createTextNode(text);
        range.insertNode(node);

        // Move caret to the end of the newly inserted text node.
        range.setStart(node, node.length);
        range.setEnd(node, node.length);
        selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);

        // Dispatch input event to trigger Markdown Input to parse the new text
        target.dispatchEvent(new Event('input', {bubbles: true}));
    }
};

/**
 * Checks whether an image contains Slack's metadata identifying it as an emoji.
 *
 * @param image The image element to inspect.
 * @returns `true` when Slack's emoji metadata is present; otherwise, `false`.
 */
function isEmojiImage(image: HTMLImageElement): boolean {
    const dataset = image.dataset;

    return dataset.stringifyEmoji !== undefined || dataset.stringifyType === 'emoji';
}

/**
 * Returns the text that should replace an image identified by Slack's emoji metadata.
 *
 * @param image Image element being pasted.
 * @returns The shortcode or legacy alt text, or an empty string when the image should remain unchanged.
 */
function getEmojiReplacementText(image: HTMLImageElement): string {
    if (!isEmojiImage(image)) {
        return '';
    }

    // Slack's data-* metadata identifies the emoji and supplies its shortcode, with alt text as the legacy fallback.
    const shortcode = image.dataset.stringifyEmoji;
    return shortcode?.length ? shortcode : image.alt;
}

const ALT_ATTRIBUTE_REGEX = /(\balt\s*=\s*)(?:"([^"]*)"|'([^']*)')/i;
const ALT_NEWLINE_REGEX = /(?:[\r\n]|&#(?:10|13|x0?[ad]);)+/gi;
const HREF_ATTRIBUTE_REGEX = /(\shref\s*=\s*)(?:"([^"]*)"|'([^']*)')/i;
const OPEN_ANCHOR_TAG_REGEX = /^<a\b(?:"[^"]*"|'[^']*'|[^'">])*>/i;

function findEnclosingAnchor(node: ReturnType<typeof DomUtils.getElementsByTagName>[number]) {
    let current = node.parent;
    while (current) {
        if (DomUtils.isTag(current) && current.name === 'a') {
            return current;
        }
        current = current.parent;
    }
    return null;
}

/**
 * Replaces recognized emoji image tags, collapses newlines in image alt attributes, and percent-encodes
 * parentheses in enclosing anchor href attributes while preserving every other character from the original clipboard HTML.
 *
 * @param html Original clipboard HTML.
 * @param images Images parsed from the clipboard HTML.
 * @param replacements Replacement text keyed by its corresponding parsed image.
 * @returns Clipboard HTML with emoji tags replaced, multiline image alt attributes normalized, and linked-image href parentheses encoded.
 */
function prepareImagesInHTML(html: string, images: HTMLImageElement[], replacements: Map<HTMLImageElement, string>): string {
    const hasMultilineAlt = images.some((image) => !replacements.has(image) && /[\r\n]/.test(image.alt));
    const hasParenLinkedImage = images.some((image) => !replacements.has(image) && /[()]/.test(image.closest('a')?.getAttribute('href') ?? ''));
    if (replacements.size === 0 && !hasMultilineAlt && !hasParenLinkedImage) {
        return html;
    }

    const sourceDocument = parseDocument(html, {withStartIndices: true, withEndIndices: true});
    const sourceImages = DomUtils.getElementsByTagName('img', sourceDocument, true);
    if (sourceImages.length !== images.length) {
        return html;
    }

    const sourceReplacements: Array<{startIndex: number; endIndex: number; text: string}> = [];
    const encodedAnchors = new Set<(typeof sourceImages)[number]>();
    for (const [index, image] of images.entries()) {
        const sourceImage = sourceImages.at(index);
        if (sourceImage?.startIndex === null || sourceImage?.startIndex === undefined || sourceImage.endIndex === null) {
            return html;
        }

        const replacement = replacements.get(image);
        if (replacement) {
            sourceReplacements.push({
                startIndex: sourceImage.startIndex,
                endIndex: sourceImage.endIndex,
                text: Str.htmlEncode(replacement),
            });
            continue;
        }

        if (/[\r\n]/.test(image.alt)) {
            const imageTag = html.slice(sourceImage.startIndex, sourceImage.endIndex + 1);
            const normalizedImageTag = imageTag.replace(ALT_ATTRIBUTE_REGEX, (_match, prefix: string, doubleQuoted?: string, singleQuoted?: string) => {
                const quote = doubleQuoted !== undefined ? '"' : "'";
                const rawAlt = doubleQuoted ?? singleQuoted ?? '';
                return `${prefix}${quote}${rawAlt.replace(ALT_NEWLINE_REGEX, ' ')}${quote}`;
            });

            if (normalizedImageTag !== imageTag) {
                sourceReplacements.push({
                    startIndex: sourceImage.startIndex,
                    endIndex: sourceImage.endIndex,
                    text: normalizedImageTag,
                });
            }
        }

        const enclosingAnchor = findEnclosingAnchor(sourceImage);
        if (enclosingAnchor && !encodedAnchors.has(enclosingAnchor) && enclosingAnchor.startIndex !== null && enclosingAnchor.startIndex !== undefined) {
            encodedAnchors.add(enclosingAnchor);
            const openTagMatch = OPEN_ANCHOR_TAG_REGEX.exec(html.slice(enclosingAnchor.startIndex));
            if (openTagMatch) {
                const openTag = openTagMatch[0];
                const encodedOpenTag = openTag.replace(HREF_ATTRIBUTE_REGEX, (_match, prefix: string, doubleQuoted?: string, singleQuoted?: string) => {
                    const quote = doubleQuoted !== undefined ? '"' : "'";
                    const rawHref = doubleQuoted ?? singleQuoted ?? '';
                    return `${prefix}${quote}${rawHref.replace(/[()]/g, (paren) => (paren === '(' ? '%28' : '%29'))}${quote}`;
                });

                if (encodedOpenTag !== openTag) {
                    sourceReplacements.push({
                        startIndex: enclosingAnchor.startIndex,
                        endIndex: enclosingAnchor.startIndex + openTag.length - 1,
                        text: encodedOpenTag,
                    });
                }
            }
        }
    }

    let preparedHTML = html;
    for (const replacement of sourceReplacements.toSorted((first, second) => second.startIndex - first.startIndex)) {
        preparedHTML = preparedHTML.slice(0, replacement.startIndex) + replacement.text + preparedHTML.slice(replacement.endIndex + 1);
    }

    return preparedHTML;
}

const useHtmlPaste: UseHtmlPaste = (textInputRef, preHtmlPasteCallback, isActive = false, maxLength = CONST.MAX_COMMENT_LENGTH + 1) => {
    const [personalDetailsList] = useAllPersonalDetails();
    const [reports] = useOnyx(ONYXKEYS.COLLECTION.REPORT);

    /**
     * Set pasted text to clipboard
     * @param {String} text
     */
    const paste = useCallback(
        (text: string) => {
            try {
                const textInputHTMLElement = textInputRef.current;
                if (!(textInputHTMLElement instanceof HTMLElement)) {
                    return;
                }
                if (textInputHTMLElement.hasAttribute('contenteditable')) {
                    insertAtCaret(textInputHTMLElement, text, maxLength);
                } else if (textInputHTMLElement instanceof HTMLInputElement || textInputHTMLElement instanceof HTMLTextAreaElement) {
                    const availableLength = maxLength - (textInputHTMLElement.value?.length ?? 0);
                    textInputHTMLElement.setRangeText(text.slice(0, availableLength));
                } else {
                    return;
                }

                requestAnimationFrame(() => {
                    const selection = window.getSelection();
                    if (selection && selection.rangeCount > 0) {
                        const range = selection.getRangeAt(0);
                        const caretRect = range.getBoundingClientRect();
                        const inputRect = textInputHTMLElement.getBoundingClientRect();

                        // Calculate position need to scroll to
                        const scrollLeft = Math.max(0, caretRect.left - inputRect.left + textInputHTMLElement.scrollLeft - textInputHTMLElement.clientWidth / 2);
                        const scrollTop = Math.max(0, caretRect.top - inputRect.top + textInputHTMLElement.scrollTop - textInputHTMLElement.clientHeight / 2);

                        // Auto scroll to the position of cursor
                        textInputHTMLElement.scrollLeft = scrollLeft;
                        textInputHTMLElement.scrollTop = scrollTop;
                    }
                });

                // Pointer will go out of sight when a large paragraph is pasted on the web. Refocusing the input keeps the cursor in view.
                // To avoid the keyboard toggle issue in mWeb if using blur() and focus() functions, we just need to dispatch the event to trigger the onFocus handler
                // We need to trigger the bubbled "focusin" event to make sure the onFocus handler is triggered
                textInputHTMLElement.dispatchEvent(
                    new FocusEvent('focusin', {
                        bubbles: true,
                    }),
                );
            } catch (e) {}
            // We only need to set the callback once.
        },
        [maxLength, textInputRef],
    );

    /**
     * Paste the plaintext content into Composer.
     * If the clipboard contains a single URL and there is selected text, wrap the selected text in a markdown link.
     */
    const handlePastePlainText = useCallback(
        (event: ClipboardEvent) => {
            const clipboardText = event.clipboardData?.getData('text/plain') || event.clipboardData?.getData('text/uri-list');
            if (!clipboardText) {
                return;
            }

            const selection = window.getSelection?.();
            const selectedText = selection?.toString() ?? '';

            if (isStandaloneURL(clipboardText) && selectedText) {
                paste(toMarkdownLink(selectedText, clipboardText));
                return;
            }

            paste(clipboardText);
        },
        [paste],
    );

    const handlePaste = useCallback(
        (event: ClipboardEvent) => {
            if (!textInputRef.current) {
                return;
            }

            if (preHtmlPasteCallback?.(event)) {
                return;
            }

            const isFocused = textInputRef.current?.isFocused();

            if (!isFocused) {
                return;
            }

            event.preventDefault();

            const TEXT_HTML = 'text/html';
            const pastedHTML = event.clipboardData?.types?.includes(TEXT_HTML) ? (event.clipboardData.getData(TEXT_HTML) ?? '') : '';

            let preparedHTML = pastedHTML;
            if (pastedHTML) {
                const domparser = new DOMParser();
                const htmlDocument = domparser.parseFromString(pastedHTML, TEXT_HTML);
                const embeddedImages = Array.from(htmlDocument.images);
                const emojiImageReplacements = new Map<HTMLImageElement, string>();

                // Collect emoji replacements before parsing HTML so they do not become inaccessible markdown image URLs.
                for (const image of embeddedImages) {
                    const emojiText = getEmojiReplacementText(image);

                    if (!emojiText) {
                        continue;
                    }

                    emojiImageReplacements.set(image, emojiText);
                }

                preparedHTML = prepareImagesInHTML(pastedHTML, embeddedImages, emojiImageReplacements);
            }

            // Empty HTML, native `<p dir="ltr">` wrappers, and HTML that converts to nothing fall back to text/plain.
            const composerPaste = resolveComposerPaste(preparedHTML, (html) =>
                Parser.htmlToMarkdown(html, {reportIDToName: buildReportIDToNameMap(reports), accountIDToName: buildAccountIDToNameMap(personalDetailsList)}),
            );
            if (composerPaste.kind === 'html') {
                paste(composerPaste.markdown);
                return;
            }
            handlePastePlainText(event);
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [handlePastePlainText, paste, personalDetailsList, preHtmlPasteCallback, reports],
    );

    const handlePasteRef = useRef<(event: ClipboardEvent) => void>(handlePaste);
    useEffect(() => {
        handlePasteRef.current = handlePaste;
    }, [handlePaste]);

    useEffect(() => {
        if (!isActive) {
            return;
        }

        const listener = (event: ClipboardEvent) => {
            handlePasteRef.current(event);
        };

        document.addEventListener('paste', listener, true);

        return () => {
            document.removeEventListener('paste', listener, true);
        };
    }, [isActive]);

    return {
        handlePastePlainText,
    };
};

export default useHtmlPaste;

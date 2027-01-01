import type {Constructor} from "../../type/types.ts";
import {TranslatableText} from "../../i18n/TranslatableText.ts";
import {TextElement} from "../../client/page/TextElement.ts";
import {BindTextList} from "../../client/page/BindTextList.ts";

/** query the closest `Element` for input */
export function closest(element: unknown, selector: string): Element | null {
    return element instanceof HTMLElement ? element.closest(selector) : null;
}

/** query the closest `HTMLElement` for input */
export function closestHTML(element: unknown, selector: string): HTMLElement | null {
    if (element instanceof HTMLElement) {
        const target = element.closest(selector);
        if (target instanceof HTMLElement) return target
    }
    return null;
}

/** get `data-action` attribute */
export function dataAction(element: Element | null) {
    return element === null ? null : element.getAttribute('data-action');
}

/** query `HTMLElement` by `selectors`, throw when no target */
export function assert(target: HTMLElement, selectors: string): HTMLElement {
    const result = target.querySelector(selectors);
    if (result instanceof HTMLElement) {
        return result;
    }
    throw new Error(`Cannot find element with query: ${selectors}`);
}

/** query `HTMLElement` by `selectors`, throw when doesn't match `type` */
export function as<T extends HTMLElement>(
    target: HTMLElement,
    selectors: string,
    type: Constructor<T>
): T {
    const result = target.querySelector(selectors);
    if (result instanceof type) {
        return result;
    }
    throw new Error(`Cannot find element with query: ${selectors}`);
}

export function bindText(
    target: HTMLElement,
    selectors: string,
    text: TranslatableText | string
): TextElement {
    return new TextElement(assert(target, selectors), text);
}

/** traverse target's children, then build `TextElement` from their `data-i18n` attribute */
export function bindFrom(target: HTMLElement): BindTextList {
    const nodes = target.querySelectorAll('[data-i18n]');
    const binds: TextElement[] = [];

    for (const node of nodes) {
        if (!(node instanceof HTMLElement)) continue;

        const key = node.getAttribute('data-i18n');
        if (key == null) continue;

        const attr = node.getAttribute('data-i18n-attr');
        const attrs = attr === null ? null :
            attr.split(',')
                .values()
                .map(s => s.trim())
                .filter(Boolean)
                .toArray();

        binds.push(new TextElement(node, key, attrs));
    }

    return new BindTextList(binds);
}
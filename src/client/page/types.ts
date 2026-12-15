import {TranslatableText, type TranslatableTextArg} from "../../i18n/TranslatableText.ts";

export type GuiText = string | TranslatableText;

export function textOf(value: GuiText): string {
    return typeof value === 'string' ? value : value.toString();
}

export function toTrans(text: TranslatableText | string): TranslatableText {
    return typeof text === 'string' ? TranslatableText.of(text) : text;
}

export function fromKey(key: string): string {
    return TranslatableText.of(key).asString();
}

export function translate(key: string, ...args: TranslatableTextArg[]): string {
    return new TranslatableText(key, args.length === 0 ? null : args).asString();
}
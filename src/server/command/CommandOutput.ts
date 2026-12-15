import type {TranslatableTextArg} from "../../i18n/TranslatableText.ts";

export interface CommandOutput {
    sendMessage(msg: string): void;

    sendTranslatable(key: string, args?: TranslatableTextArg[]): void;

    shouldTrackOutput(): boolean;

    cannotBeSilenced(): boolean;
}
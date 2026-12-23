import type {TextComponent} from "../../i18n/TranslatableText.ts";

export interface CommandOutput {
    sendMessage(msg: string): void;

    sendTranslatable(key: string, args?: TextComponent[]): void;

    shouldTrackOutput(): boolean;

    cannotBeSilenced(): boolean;
}
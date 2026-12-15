import {LangManager} from "./LangManager.ts";
import {StringReader} from "../brigadier/StringReader.ts";

export type TranslatableTextArg = string | TranslatableText;

/**
 * Root text is depth 0. Limits both local and network-decoded nesting so
 * cyclic or malicious input cannot exhaust the call stack.
 */
export const MAX_TRANSLATION_DEPTH = 16;

export class TranslatableText {
    public static readonly NONE = TranslatableText.of('');

    public readonly key: string;
    public readonly args: readonly TranslatableTextArg[] | null;

    private ordered: string = '';
    private lang: string = '';

    public constructor(key: string, args: TranslatableTextArg[] | null) {
        this.key = key;
        this.args = args;
    }

    public static of(key: string): TranslatableText {
        return new TranslatableText(key, null);
    }

    private format(template: string, depth: number): string {
        if (!this.args || this.args.length === 0) return template;

        const reader = new StringReader(template);
        const parts: string[] = [];
        let argIndex = 0;

        while (reader.canRead()) {
            const char = reader.peek();
            if (char !== '{') {
                if (char === '}') {
                    throw new SyntaxError('Single placeholder detected. Use \\} to escape');
                }

                // skip escape
                if (char === '\\') {
                    reader.skip();
                }

                parts.push(reader.read());
                continue;
            }

            reader.skip();
            if (reader.peek() === '{') {
                throw new SyntaxError('Nested placeholders detected. Use \\{ to escape.');
            }
            if (reader.peek() !== '}') {
                throw new SyntaxError('Unclose placeholder detected.');
            }
            reader.skip();

            const arg = this.args[argIndex++];
            if (arg === undefined) {
                parts.push('<missing>');
            } else if (typeof arg === 'string') {
                parts.push(arg);
            } else {
                parts.push(arg.resolve(depth + 1));
            }
        }

        return parts.join('');
    }

    public toString(): string {
        const lang = LangManager.currentLang();
        if (this.lang !== lang) {
            this.ordered = this.asString();
            this.lang = lang;
        }
        return this.ordered;
    }

    private resolve(depth: number): string {
        if (depth > MAX_TRANSLATION_DEPTH) {
            throw new RangeError(`TranslatableText nesting exceeds maximum depth of ${MAX_TRANSLATION_DEPTH}`);
        }

        const template = LangManager.getText(this.key);
        if (template === undefined) return this.key;
        if (!this.args) return template;
        return this.format(template, depth);
    }

    public asString(): string {
        return this.resolve(0);
    }

    public toJSON() {
        return {key: this.key, args: this.args};
    }
}

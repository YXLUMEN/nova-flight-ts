import {LangManager} from "./LangManager.ts";
import {StringReader} from "../brigadier/StringReader.ts";

export class TranslatableText {
    public static readonly NONE = TranslatableText.of('');

    private ordered: string = '';
    private lang: string = '';

    private readonly key: string;
    private readonly args: string[] | null;

    public constructor(key: string, args: string[] | null) {
        this.key = key;
        this.args = args;
    }

    public static of(key: string): TranslatableText {
        return new TranslatableText(key, null);
    }

    public getKey(): string {
        return this.key;
    }

    /** 仅在构造有参数时生效 */
    public changeArgs(args: string[]) {
        if (!this.args) return;
        this.args.length = 0;
        this.args.push(...args);
        this.reload();
    }

    public reload(): void {
        this.lang = '';
    }

    private format(template: string): string {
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

                // 跳过转义符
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

            parts.push(this.args[argIndex++] ?? '<missing>');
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

    public asString(): string {
        const template = LangManager.getText(this.key);
        if (template === undefined) return this.key;
        if (!this.args) return template;
        return this.format(template);
    }

    public toJSON() {
        return {key: this.key, args: this.args};
    }
}
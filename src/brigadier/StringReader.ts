export class StringReader {
    private readonly string: string;
    private cursor: number;

    public constructor(text: string, cursor: number = 0) {
        this.string = text;
        this.cursor = cursor;
    }

    public static fromReader(reader: StringReader): StringReader {
        return new StringReader(reader.string, reader.cursor);
    }

    public getString(): string {
        return this.string;
    }

    public setCursor(cursor: number): void {
        this.cursor = cursor;
    }

    public getRemainingLength(): number {
        return this.string.length - this.cursor;
    }

    public getTotalLength(): number {
        return this.string.length;
    }

    public getCursor(): number {
        return this.cursor;
    }

    public getRead(): string {
        return this.string.substring(0, this.cursor);
    }

    public getRemaining(): string {
        return this.string.substring(this.cursor);
    }

    public canRead(length: number = 1): boolean {
        return this.cursor + length <= this.string.length;
    }

    public peek(offset: number = 0): string {
        return this.string.charAt(this.cursor + offset);
    }

    public read(): string {
        return this.string.charAt(this.cursor++);
    }

    public skip(): void {
        this.cursor++;
    }

    public static isAllowedNumber(c: string): boolean {
        return StringReader.isAllowedNumCode(c.charCodeAt(0));
    }

    public static isAllowedNumCode(code: number): boolean {
        return (code >= 48 && code <= 57) // '0'..'9'
            || code === 43 // +
            || code === 45 // -
            || code === 46 // .
            || code === 69 // E
            || code === 101; // e
    }

    public static isAllowedInUnquotedString(c: string) {
        return /[0-9A-Za-z_\-.+]/.test(c);
    }

    public static isQuotedStringStart(c: string): boolean {
        return c === '"' || c === "'";
    }

    public skipWhitespace() {
        while (this.canRead() && this.peek() === ' ') {
            this.skip();
        }
    }

    public skipAnyWhitespace(): void {
        while (this.canRead() && /\s/.test(this.peek())) {
            this.skip();
        }
    }

    public expect(char: string): void {
        if (!this.canRead() || this.peek() !== char) {
            throw new Error(`Expected '${char}' at position ${this.getCursor()}, got '${this.peek()}'`);
        }
        this.skip();
    }

    public readInt(): number {
        const start = this.cursor;
        while (this.canRead() && StringReader.isAllowedNumber(this.peek())) {
            this.skip();
        }

        const number = this.string.substring(start, this.cursor);
        if (number.length === 0) {
            throw new Error("Nothing to pares as Integer");
        }

        const int = Number(number);
        if (Number.isSafeInteger(int)) return int;

        this.cursor = start;
        throw new Error("Not a safe integer");
    }

    public readBitInt(): bigint {
        const start = this.cursor;
        while (this.canRead() && StringReader.isAllowedNumber(this.peek())) {
            this.skip();
        }

        const number = this.string.substring(start, this.cursor);
        if (number.length === 0) {
            throw new Error("Nothing to pares as BigInt/Long");
        }

        try {
            return BigInt(number);
        } catch (e) {
            this.cursor = start;
            throw e;
        }
    }

    public readDouble(): number {
        const start = this.cursor;
        while (this.canRead() && StringReader.isAllowedNumber(this.peek())) {
            this.skip();
        }

        const number = this.string.substring(start, this.cursor);
        if (number.length === 0) {
            throw new Error("Nothing to pares as Double");
        }

        const double = Number(number);
        if (Number.isFinite(double)) return double;

        this.cursor = start;
        throw new Error("Not a integer");
    }

    public readUnquotedString(): string {
        const start = this.cursor;
        while (this.canRead() && StringReader.isAllowedInUnquotedString(this.peek())) {
            this.skip();
        }

        return this.string.substring(start, this.cursor);
    }

    public readQuotedString(): string {
        if (!this.canRead()) return '';

        const next = this.peek();
        if (!StringReader.isQuotedStringStart(next)) {
            throw new Error("Char is not quoted");
        }

        this.skip();
        return this.readStringUntil(next);
    }

    public readStringUntil(terminator: string): string {
        const result: string[] = [];
        let escaped = false;

        while (this.canRead()) {
            const char = this.read();
            if (escaped) {
                if (char === terminator || char === '\\') {
                    result.push(char);
                    escaped = false;
                } else {
                    this.setCursor(this.getCursor() - 1);
                    throw new Error("Reader Invalid escape");
                }
            } else if (char === '\\') {
                escaped = true;
            } else if (char === terminator) {
                return result.join('');
            } else {
                result.push(char);
            }
        }

        throw new Error("Reader Expected end of quote");
    }

    public readString(): string {
        if (!this.canRead()) return '';

        const next = this.peek();
        if (StringReader.isQuotedStringStart(next)) {
            this.skip();
            return this.readStringUntil(next);
        }

        return this.readUnquotedString();
    }
}
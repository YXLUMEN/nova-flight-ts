import {plainRGB} from "./util.ts";

const REGEX = /\x1b\[([0-9;:]*)m|%([cb])#(?:([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})|);/g;
const NUM_REG = /^\d+$/;

export class AnsiParser {
    // \x1b[x;xm / %c#xxx; / %b#xxx
    public static parseToElement(msg: string): HTMLDivElement {
        const container = document.createElement('div');
        const state = new AnsiStyleState();

        let lastIndex = 0;
        let match: RegExpExecArray | null;
        REGEX.lastIndex = 0;
        while ((match = REGEX.exec(msg)) !== null) {
            // Add the previous paragraph of plain text
            if (match.index > lastIndex) {
                const text = msg.slice(lastIndex, match.index);
                container.appendChild(this.createSpan(text, state));
            }

            if (match[1] !== undefined) {
                this.applySgr(match[1], state);
            } else {
                const color = match[3] === undefined ? null : `#${match[3]}`;
                state.set(color, match[2] === 'c' ? 38 : 48);
            }
            lastIndex = REGEX.lastIndex;
        }

        // Add the last paragraph of text
        if (lastIndex < msg.length) {
            const text = msg.slice(lastIndex);
            container.appendChild(this.createSpan(text, state));
        }

        return container;
    }

    private static applySgr(parameters: string, state: AnsiStyleState): void {
        // ESC[m equal to ESC[0m.
        if (parameters === '') {
            state.reset();
            return;
        }

        const codes = parameters.split(';');
        for (let i = 0; i < codes.length; i++) {
            const parameter = codes[i]!;

            if (parameter.includes(':')) {
                this.applyColonColor(parameter, state);
                continue;
            }

            const code = parameter === '' ? 0 : this.parseNumber(parameter);
            if (code === null) continue;

            if (code === 0) {
                state.reset();
            } else if (code === 39) {
                state.foreground = null;
            } else if (code === 49) {
                state.background = null;
            } else if (code >= 30 && code <= 37) {
                state.foreground = this.colorFromAnsi16(code - 30);
            } else if (code >= 90 && code <= 97) {
                state.foreground = this.colorFromAnsi16(code - 90 + 8);
            } else if (code >= 40 && code <= 47) {
                state.background = this.colorFromAnsi16(code - 40);
            } else if (code >= 100 && code <= 107) {
                state.background = this.colorFromAnsi16(code - 100 + 8);
            } else if (code === 38 || code === 48) {
                const mode = codes[i + 1];
                if (mode !== '5' && mode !== '2') continue;

                // Consumption mode and its parameters; skip illegal parameters
                i++;
                const argumentCount = mode === '5' ? 1 : 3;
                const argumentsStart = i + 1;
                let available = 0;
                while (available < argumentCount && i + 1 < codes.length) {
                    i++;
                    available++;
                }
                if (available !== argumentCount) continue;

                const color = this.colorFromExtendedArgs(codes, mode, argumentsStart);
                if (color === null) continue;
                state.set(color, code);
            }
        }
    }

    private static colorFromExtendedArgs(
        codes: string[],
        mode: '2' | '5',
        start: number,
    ): string | null {
        if (mode === '5') {
            const index = this.parseNumber(codes[start]!);
            return index !== null && index <= 255 ? this.colorFrom256(index) : null;
        }

        const red = this.parseNumber(codes[start]!);
        const green = this.parseNumber(codes[start + 1]!);
        const blue = this.parseNumber(codes[start + 2]!);
        if (red === null || green === null || blue === null) return null;
        if (red > 255 || green > 255 || blue > 255) return null;
        return plainRGB(red, green, blue);
    }

    private static applyColonColor(parameter: string, state: AnsiStyleState): void {
        const parts = parameter.split(':');
        const code = this.parseNumber(parts[0] ?? '');
        if (code !== 38 && code !== 48) return;

        let color: string;
        if (parts[1] === '5') {
            const index = parts.length >= 3 ? this.parseNumber(parts[2]!) : null;
            if (index === null || index > 255) return;
            color = this.colorFrom256(index);
        } else if (parts[1] === '2' && parts.length >= 5) {
            // ITU T.416 允许在模式与 RGB 之间带一个可选的色彩空间参数
            const start = parts.length - 3;
            const red = this.parseNumber(parts[start] ?? '');
            const green = this.parseNumber(parts[start + 1] ?? '');
            const blue = this.parseNumber(parts[start + 2] ?? '');
            if (red === null || green === null || blue === null) return;
            if (red > 255 || green > 255 || blue > 255) return;
            color = plainRGB(red, green, blue);
        } else {
            return;
        }

        if (code === 38) state.foreground = color;
        else state.background = color;
    }

    /**
     * xterm/Windows
     * 普通色使用 128 级通道(白色为 192),亮色使用 255 级通道(亮黑为 128)
     */
    private static colorFromAnsi16(index: number): string {
        if (index === 7) return plainRGB(192, 192, 192);
        if (index === 8) return plainRGB(128, 128, 128);

        const bits = index & 7;
        const channel = index < 8 ? 128 : 255;
        return plainRGB(
            bits & 1 ? channel : 0,
            bits & 2 ? channel : 0,
            bits & 4 ? channel : 0,
        );
    }

    private static colorFrom256(index: number): string {
        if (index < 16) return this.colorFromAnsi16(index);

        if (index < 232) {
            const value = index - 16;
            const red = Math.floor(value / 36);
            const green = Math.floor(value / 6) % 6;
            const blue = value % 6;
            return plainRGB(
                this.cubeComponent(red),
                this.cubeComponent(green),
                this.cubeComponent(blue),
            );
        }

        const gray = 8 + (index - 232) * 10;
        return plainRGB(gray, gray, gray);
    }

    private static cubeComponent(component: number): number {
        return component === 0 ? 0 : 55 + 40 * component;
    }

    private static parseNumber(value: string): number | null {
        if (!NUM_REG.test(value)) return null;
        const number = Number(value);
        return Number.isSafeInteger(number) ? number : null;
    }

    private static createSpan(text: string, state: AnsiStyleState): HTMLSpanElement {
        const span = document.createElement('span');
        span.textContent = text;
        state.apply(span);
        return span;
    }
}

class AnsiStyleState {
    public foreground: string | null = null;
    public background: string | null = null;

    public set(color: string | null, code: number): void {
        if (code === 38) this.foreground = color;
        else if (code === 48) this.background = color;
    }

    public reset(): void {
        this.foreground = null;
        this.background = null;
    }

    public apply(element: HTMLElement) {
        const style = element.style;
        if (this.foreground) style.color = this.foreground;
        if (this.background) style.backgroundColor = this.background;
    }
}
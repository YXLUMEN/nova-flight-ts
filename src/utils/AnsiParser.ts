import {plainRGB} from "./util.ts";

const REGEX = /\x1b\[([0-9;:]*)m|%c#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4});/g;
const NUM_REG = /^\d+$/;

export class AnsiParser {
    // \x1b[xm or %c#xxx;
    public static parseToElement(msg: string): HTMLDivElement {
        const container = document.createElement('div');

        let lastIndex = 0;
        let currentColor: string | null = null;

        let match: RegExpExecArray | null;
        REGEX.lastIndex = 0;
        while ((match = REGEX.exec(msg)) !== null) {
            // 添加前一段普通文本
            if (match.index > lastIndex) {
                const text = msg.slice(lastIndex, match.index);
                container.appendChild(this.createSpan(text, currentColor));
            }

            currentColor = match[1] !== undefined
                ? this.applySgr(match[1], currentColor)
                : `#${match[2]!}`;
            lastIndex = REGEX.lastIndex;
        }

        // 添加最后一段文本
        if (lastIndex < msg.length) {
            const text = msg.slice(lastIndex);
            container.appendChild(this.createSpan(text, currentColor));
        }

        return container;
    }

    private static applySgr(parameters: string, currentColor: string | null): string | null {
        // ESC[m 等价于 ESC[0m.
        if (parameters === '') return null;

        const codes = parameters.split(';');
        let color = currentColor;

        for (let i = 0; i < codes.length; i++) {
            const parameter = codes[i]!;

            if (parameter.includes(':')) {
                const colonColor = this.parseColonColor(parameter);
                if (colonColor !== undefined) color = colonColor;
                continue;
            }

            const code = parameter === '' ? 0 : this.parseNumber(parameter);
            if (code === null) continue;

            if (code === 0 || code === 39) {
                color = null;
            } else if (code >= 30 && code <= 37) {
                color = this.colorFromAnsi16(code - 30);
            } else if (code >= 90 && code <= 97) {
                color = this.colorFromAnsi16(code - 90 + 8);
            } else if (code === 38 || code === 48) {
                const foreground = code === 38;
                const mode = codes[i + 1];

                if (mode !== '5' && mode !== '2') continue;

                // 消费扩展颜色自己的参数, 避免把 RGB 数值当成下一条 SGR 指令.
                i++;
                const argumentCount = mode === '5' ? 1 : 3;
                const values: (number | null)[] = [];
                for (let j = 0; j < argumentCount && i + 1 < codes.length; j++) {
                    i++;
                    values.push(this.parseNumber(codes[i]!));
                }

                if (values.length !== argumentCount || values.includes(null) || !foreground) {
                    continue;
                }

                if (mode === '5') {
                    const index = values[0]!;
                    if (index <= 255) color = this.colorFrom256(index);
                } else {
                    const [red, green, blue] = values;
                    if (red! <= 255 && green! <= 255 && blue! <= 255) {
                        color = plainRGB(red!, green!, blue!);
                    }
                }
            }
        }

        return color;
    }

    /**
     * 冒号形式的扩展颜色,例如 `38:2::255:0:0` 或 `38:5:196`.
     * 返回 undefined 表示忽略该参数,返回 null 表示重置.
     */
    private static parseColonColor(parameter: string): string | null | undefined {
        const parts = parameter.split(':');
        const code = parts.length >= 2 ? this.parseNumber(parts[0]!) : null;
        if (code !== 38 && code !== 48) return undefined;

        const foreground = code === 38;
        if (parts[1] === '5') {
            const index = parts.length >= 3 ? this.parseNumber(parts[2]!) : null;
            if (index === null || index > 255) return undefined;
            return foreground ? this.colorFrom256(index) : undefined;
        }

        if (parts[1] === '2' && parts.length >= 5) {
            if (!foreground) return undefined;

            // ITU T.416 允许在模式与 RGB 之间带一个可选的色彩空间参数.
            const [redParameter, greenParameter, blueParameter] = parts.slice(-3);
            const red = this.parseNumber(redParameter ?? '');
            const green = this.parseNumber(greenParameter ?? '');
            const blue = this.parseNumber(blueParameter ?? '');
            if (red === null || green === null || blue === null) return undefined;
            if (red > 255 || green > 255 || blue > 255) return undefined;
            return plainRGB(red, green, blue);
        }

        return undefined;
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

    private static createSpan(text: string, color: string | null): HTMLSpanElement {
        const span = document.createElement('span');
        span.textContent = text;
        if (color) span.style.color = color;
        return span;
    }
}

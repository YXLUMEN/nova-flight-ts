import {afterEach, describe, expect, it, vi} from "vitest";
import {AnsiParser} from "../src/utils/AnsiParser.ts";

interface TestElement {
    tagName: string;
    textContent: string;
    style: { color: string; backgroundColor: string };
    children: TestElement[];

    appendChild(child: TestElement): TestElement;
}

class FakeElement implements TestElement {
    public textContent = "";
    // Browser will normalize into rgb.
    public readonly style = {color: "", backgroundColor: ""};
    public readonly children: TestElement[] = [];

    public constructor(public readonly tagName: string) {
    }

    public appendChild(child: TestElement): TestElement {
        this.children.push(child);
        return child;
    }
}

function installDom(): void {
    vi.stubGlobal("document", {
        createElement: (tagName: string) => new FakeElement(tagName),
    });
}

function parse(msg: string): TestElement {
    return AnsiParser.parseToElement(msg) as unknown as TestElement;
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("AnsiParser ANSI SGR 颜色", () => {
    it("将基础前景色和亮前景色转换为标准调色板的 CSS 颜色", () => {
        installDom();

        const colors: Array<[number, string]> = [
            [30, "rgb(0,0,0)"],
            [31, "rgb(128,0,0)"],
            [32, "rgb(0,128,0)"],
            [33, "rgb(128,128,0)"],
            [34, "rgb(0,0,128)"],
            [35, "rgb(128,0,128)"],
            [36, "rgb(0,128,128)"],
            [37, "rgb(192,192,192)"],
            [90, "rgb(128,128,128)"],
            [91, "rgb(255,0,0)"],
            [92, "rgb(0,255,0)"],
            [93, "rgb(255,255,0)"],
            [94, "rgb(0,0,255)"],
            [95, "rgb(255,0,255)"],
            [96, "rgb(0,255,255)"],
            [97, "rgb(255,255,255)"],
        ];

        for (const [code, expected] of colors) {
            const span = parse(`\x1b[${code}mtext`).children[0]!;
            expect(span.textContent, String(code)).toBe("text");
            expect(span.style.color, String(code)).toBe(expected);
        }
    });

    it("解析 256 色索引的色立方、灰度和基础色", () => {
        installDom();

        const msg =
            "\x1b[38;5;196mA" +
            "\x1b[38;5;21mB" +
            "\x1b[38;5;232mC" +
            "\x1b[38;5;255mD" +
            "\x1b[38;5;3mE";
        const spans = parse(msg).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D", "E"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(255,0,0)",
            "rgb(0,0,255)",
            "rgb(8,8,8)",
            "rgb(238,238,238)",
            "rgb(128,128,0)",
        ]);
    });

    it("解析真彩色及冒号形式的 256 色、真彩色", () => {
        installDom();

        const spans = parse(
            "\x1b[38;2;18;52;86mA" +
            "\x1b[38:2::255:107:107mB" +
            "\x1b[38:5:196mC"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(18,52,86)",
            "rgb(255,107,107)",
            "rgb(255,0,0)",
        ]);
    });

    it("支持 0、39 和空序列重置前景色", () => {
        installDom();

        const spans = parse(
            "\x1b[31mA\x1b[39mB\x1b[32mC\x1b[mD\x1b[33mE\x1b[0mF"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D", "E", "F"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(128,0,0)",
            "",
            "rgb(0,128,0)",
            "",
            "rgb(128,128,0)",
            "",
        ]);
    });

    it("解析基础背景色和扩展背景色, 并保持前景色独立", () => {
        installDom();

        const spans = parse(
            "\x1b[1;31;4mA" +
            "\x1b[41;32mB" +
            "\x1b[48;2;31;0;0;33mC" +
            "\x1b[48;5;31;34mD"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(128,0,0)",
            "rgb(0,128,0)",
            "rgb(128,128,0)",
            "rgb(0,0,128)",
        ]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "",
            "rgb(128,0,0)",
            "rgb(31,0,0)",
            "rgb(0,135,175)",
        ]);
    });

    it("将普通和亮背景色转换为标准调色板的 CSS 颜色", () => {
        installDom();

        const colors: Array<[number, string]> = [
            [40, "rgb(0,0,0)"],
            [41, "rgb(128,0,0)"],
            [42, "rgb(0,128,0)"],
            [43, "rgb(128,128,0)"],
            [44, "rgb(0,0,128)"],
            [45, "rgb(128,0,128)"],
            [46, "rgb(0,128,128)"],
            [47, "rgb(192,192,192)"],
            [100, "rgb(128,128,128)"],
            [101, "rgb(255,0,0)"],
            [102, "rgb(0,255,0)"],
            [103, "rgb(255,255,0)"],
            [104, "rgb(0,0,255)"],
            [105, "rgb(255,0,255)"],
            [106, "rgb(0,255,255)"],
            [107, "rgb(255,255,255)"],
        ];

        for (const [code, expected] of colors) {
            const span = parse(`\x1b[${code}mtext`).children[0]!;
            expect(span.textContent, String(code)).toBe("text");
            expect(span.style.color, String(code)).toBe("");
            expect(span.style.backgroundColor, String(code)).toBe(expected);
        }
    });

    it("39 和 49 分别重置前景、背景, 0 和空序列重置全部", () => {
        installDom();

        const spans = parse(
            "\x1b[31;44mA" +
            "\x1b[39mB" +
            "\x1b[49mC" +
            "\x1b[31;44mD" +
            "\x1b[0mE" +
            "\x1b[31;44mF" +
            "\x1b[mG"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(128,0,0)",
            "",
            "",
            "rgb(128,0,0)",
            "",
            "rgb(128,0,0)",
            "",
        ]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "rgb(0,0,128)",
            "rgb(0,0,128)",
            "",
            "rgb(0,0,128)",
            "",
            "rgb(0,0,128)",
            "",
        ]);
    });

    it("非法或不完整的扩展颜色不会清掉当前颜色, 也不会污染后续参数", () => {
        installDom();

        const spans = parse(
            "\x1b[31mA" +
            "\x1b[38;5;999mB" +
            "\x1b[38;2;300;0;0mC" +
            "\x1b[38;2;1;2mD" +
            "\x1b[999mE" +
            "\x1b[39mF"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D", "E", "F"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "rgb(128,0,0)",
            "rgb(128,0,0)",
            "rgb(128,0,0)",
            "rgb(128,0,0)",
            "rgb(128,0,0)",
            "",
        ]);
    });

    it("非法或不完整的背景扩展色不会清掉已有背景", () => {
        installDom();

        const spans = parse(
            "\x1b[44mA" +
            "\x1b[48;5;999mB" +
            "\x1b[48;2;300;0;0mC" +
            "\x1b[48;2;1;2mD" +
            "\x1b[49mE"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D", "E"]);
        expect(spans.map(span => span.style.color)).toEqual(["", "", "", "", ""]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "rgb(0,0,128)",
            "rgb(0,0,128)",
            "rgb(0,0,128)",
            "rgb(0,0,128)",
            "",
        ]);
    });

    it("只接受数字 SGR, 旧的 CSS 自定义标记按普通文本保留", () => {
        installDom();

        const msg = "\x1b[redmtext";
        const spans = parse(msg).children;

        expect(spans).toHaveLength(1);
        expect(spans[0]!.textContent).toBe(msg);
        expect(spans[0]!.style.color).toBe("");
    });

    it("解析 %c#Hex; 颜色标记, 并保留大小写", () => {
        installDom();

        const spans = parse("%c#FF0000;red%c#00ff00;green").children;

        expect(spans.map(span => span.textContent)).toEqual(["red", "green"]);
        expect(spans.map(span => span.style.color)).toEqual(["#FF0000", "#00ff00"]);
    });

    it("支持 CSS 的 3、4、6、8 位 hex 前景和背景", () => {
        installDom();

        const spans = parse(
            "%c#f00;A%b#f008;B%c#123456;C%b#12345680;D"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "#f00",
            "#f00",
            "#123456",
            "#123456",
        ]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "",
            "#f008",
            "#f008",
            "#12345680",
        ]);
    });

    it("%b#Hex; 只设置背景, 不覆盖前景, 并可用 49 / 0 重置", () => {
        installDom();

        const spans = parse(
            "%c#FF0000;A" +
            "%b#0000FF;B" +
            "\x1b[49mC" +
            "\x1b[0mD"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "#FF0000",
            "#FF0000",
            "#FF0000",
            "",
        ]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "",
            "#0000FF",
            "",
            "",
        ]);
    });

    it("%c#; 只重置前景，%b#; 只重置背景，组合可重置全部", () => {
        installDom();

        const spans = parse(
            "%c#FF0000;%b#0000FF;A" +
            "%c#;B" +
            "%c#00FF00;%b#;C" +
            "%c#;%b#;D"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "#FF0000",
            "",
            "#00FF00",
            "",
        ]);
        expect(spans.map(span => span.style.backgroundColor)).toEqual([
            "#0000FF",
            "#0000FF",
            "",
            "",
        ]);
    });

    it("shorthand 和 ANSI SGR 可以混用, 并沿用 ANSI 的重置", () => {
        installDom();

        const spans = parse(
            "%c#FF0000;A\x1b[0mB\x1b[31mC%c#00FF00;D"
        ).children;

        expect(spans.map(span => span.textContent)).toEqual(["A", "B", "C", "D"]);
        expect(spans.map(span => span.style.color)).toEqual([
            "#FF0000",
            "",
            "rgb(128,0,0)",
            "#00FF00",
        ]);
    });

    it("忽略不合法或未闭合的 %c# / %b# 标记, 保留原文", () => {
        installDom();

        const msg = "x%c#GGGGGG;y%b#FFFz%c#12345;q%b#1234567;w";
        const spans = parse(msg).children;

        expect(spans).toHaveLength(1);
        expect(spans[0]!.textContent).toBe(msg);
        expect(spans[0]!.style.color).toBe("");
        expect(spans[0]!.style.backgroundColor).toBe("");
    });
});

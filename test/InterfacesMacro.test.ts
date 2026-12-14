import {assert, describe, it} from "vitest";
import {parseSync} from "vite";

import {transformInterfacesMacro} from "../vite-plugin/InterfacesMacro.ts";
import {createInterface, interfaces} from "../src/utils/interfaces.ts";

function transform(source: string): string {
    const result = transformInterfacesMacro(source, "fixture.ts");
    if (!result) throw new Error("expected the macro to transform the source");
    return result.code;
}

function collectDecorators(node: unknown, found: string[] = []): string[] {
    if (node === null || typeof node !== "object") return found;
    if (Array.isArray(node)) {
        for (const item of node) collectDecorators(item, found);
        return found;
    }

    const record = node as Record<string, unknown>;
    if (typeof record.type !== "string") return found;
    if (record.type === "Decorator") found.push(record.type);

    for (const [key, value] of Object.entries(record)) {
        if (key === "type" || key === "start" || key === "end") continue;
        collectDecorators(value, found);
    }
    return found;
}

function assertNoDecorators(code: string): void {
    const parsed = parseSync("output.ts", code);
    assert.equal(parsed.errors.length, 0);
    assert.deepEqual(collectDecorators(parsed.program), []);
}

describe("interfaces macro - 基本改写", () => {
    it("把类装饰器改写为类体开头的 static block", () => {
        const source = [
            "@interfaces(Alpha, Beta)",
            "export class Combined implements Alpha, Beta {",
            "    alpha = 1;",
            "}",
        ].join("\n");

        const output = transform(source);

        assert.match(output, /static \{ interfaces\(Alpha, Beta\)\(this\); }/);
        assert.equal(output.includes("@interfaces"), false);
        assertNoDecorators(output);
    });

    it("支持 export default 匿名类", () => {
        const output = transform([
            "@interfaces(Alpha)",
            "export default class {",
            "    alpha = 1;",
            "}",
        ].join("\n"));

        assert.match(output, /static \{ interfaces\(Alpha\)\(this\); }/);
        assertNoDecorators(output);
    });

    it("支持 class expression", () => {
        const output = transform([
            "const Combined = @interfaces(Alpha) class Inner implements Alpha {",
            "    alpha = 1;",
            "};",
        ].join("\n"));

        assert.match(output, /static \{ interfaces\(Alpha\)\(this\); }/);
        assertNoDecorators(output);
    });

    it("原样保留装饰器参数表达式", () => {
        const output = transform([
            '@interfaces(getToken("A", {fallback: true}))',
            "class X {}",
        ].join("\n"));

        assert.match(output, /interfaces\(getToken\("A", \{fallback: true}\)\)\(this\);/);
        assertNoDecorators(output);
    });

    it("同一类上的多个 @interfaces 都执行", () => {
        const output = transform([
            "@interfaces(Alpha)",
            "@interfaces(Beta)",
            "class X {}",
        ].join("\n"));

        assert.match(output, /static \{ interfaces\(Alpha\)\(this\); interfaces\(Beta\)\(this\); }/);
        assertNoDecorators(output);
    });
});

describe("interfaces macro - 不支持的写法", () => {
    it("与其他类装饰器混用时报错", () => {
        assert.throws(
            () => transform(["@other", "@interfaces(Alpha)", "class X {}"].join("\n")),
            /only @interfaces is supported on a class/,
        );
    });

    it("裸 @interfaces 报错", () => {
        assert.throws(
            () => transform(["@interfaces", "class X {}"].join("\n")),
            /must be called with interface tokens/,
        );
    });

    it("成员装饰器报错", () => {
        assert.throws(
            () => transform([
                "class X {",
                "    @interfaces(Alpha)",
                "    method() {}",
                "}",
            ].join("\n")),
            /only supported as a class decorator/,
        );
    });
});

describe("interfaces macro - 边界情况", () => {
    it("没有 @interfaces 时不改写", () => {
        assert.equal(transformInterfacesMacro("class X {}", "fixture.ts"), null);
    });

    it("转换结果再次转换不会重复插入", () => {
        const output = transform(["@interfaces(Alpha)", "class X {}"].join("\n"));
        assert.equal(transformInterfacesMacro(output, "fixture.ts"), null);
    });

    it("运行时在类定义阶段完成打标", () => {
        const output = transform([
            "@interfaces(Alpha)",
            "class X {",
            "    value = 1;",
            "}",
        ].join("\n"));

        interface Alpha {
            readonly marker: symbol;
        }

        const Alpha = createInterface<Alpha>('Alpha');
        const factory = new Function("interfaces", "Alpha", `${output}\nreturn X;`) as any;
        const X = factory(interfaces, Alpha) as new () => { value: number };

        assert.equal(new X().value, 1);
        assert.equal(Object.hasOwn(X.prototype, Alpha.marker), true);
    });
});

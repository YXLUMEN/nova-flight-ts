import type {SourceMap} from "magic-string";
import MagicString from "magic-string";
import type {Plugin} from "vite";
import {parseSync} from "vite";

/**
 * `@interfaces(...)` 编译期宏.
 *
 * 当前 Vite/Vitest 的 Oxc 转换不支持 standard decorator 语法; 打开
 * experimentalDecorators 又会为被装饰的类生成 legacy 的 `__decorate`
 * helper.这个插件在 Oxc 之前把类装饰器改写成类体开头的 static block,
 * 于是源码可以继续写 `@interfaces(Foo)`, 产物里既没有装饰器语法, 也没有
 * `__decorate`.
 *
 *   @interfaces(Alpha, Beta)
 *   export class Combined implements Alpha, Beta { ... }
 *
 * 变成:
 *
 *   export class Combined implements Alpha, Beta {
 *       static { interfaces(Alpha, Beta)(this); }
 *       ...
 *   }
 *
 * 前提: 文件里已经 import 了 `interfaces`(写装饰器时本来就需要).
 * 只支持类装饰器, 且只支持名字恰好是 `interfaces` 的直接调用.
 * 这里只搬动调用位置, 不接管"装饰器返回新类"的语义, 所以 `interfaces`
 * 必须像现在这样原地给 prototype 打 marker.
 */

const DECORATOR_NAME = "interfaces";
const DECORATOR_PATTERN = /@\s*interfaces\b/;

type AnyNode = {
    type: string;
    start: number;
    end: number;
    [key: string]: unknown;
};

type DecoratorNode = AnyNode & {
    type: "Decorator";
    expression: AnyNode;
};

export type InterfacesMacroResult = {
    code: string;
    map: SourceMap;
};

function isNode(value: unknown): value is AnyNode {
    if (value === null || typeof value !== "object") return false;
    const node = value as Partial<AnyNode>;
    return typeof node.type === "string"
        && typeof node.start === "number"
        && typeof node.end === "number";
}

function isClassNode(node: AnyNode): boolean {
    return node.type === "ClassDeclaration" || node.type === "ClassExpression";
}

function isInterfacesCall(node: AnyNode): boolean {
    if (node.type !== "CallExpression") return false;
    const callee = node.callee;
    return isNode(callee) && callee.type === "Identifier" && callee.name === DECORATOR_NAME;
}

function isInterfacesReference(node: AnyNode): boolean {
    return node.type === "Identifier" && node.name === DECORATOR_NAME;
}

function decoratorsOf(node: AnyNode): DecoratorNode[] {
    return Array.isArray(node.decorators)
        ? node.decorators.filter(isNode) as DecoratorNode[]
        : [];
}

function lineOf(code: string, offset: number): number {
    let line = 1;
    for (let i = 0; i < offset && i < code.length; i += 1) {
        if (code.charCodeAt(i) === 10) line += 1;
    }
    return line;
}

function fail(file: string, code: string, offset: number, message: string): never {
    throw new Error(`[interfaces-macro] ${message} (${file}:${lineOf(code, offset)})`);
}

/**
 * 纯转换函数, 便于单测; `file` 只用于解析语言和错误定位.
 */
export function transformInterfacesMacro(code: string, file: string): InterfacesMacroResult | null {
    if (!DECORATOR_PATTERN.test(code)) return null;

    let parsed: ReturnType<typeof parseSync>;
    try {
        parsed = parseSync(file, code);
    } catch {
        // 交给下游 Oxc 报更准确的语法错误.
        return null;
    }
    if (parsed.errors.length > 0) return null;

    const magic = new MagicString(code);
    let changed = false;

    const visit = (value: unknown): void => {
        if (Array.isArray(value)) {
            for (const item of value) visit(item);
            return;
        }
        if (!isNode(value)) return;

        if (isClassNode(value)) {
            const decorators = decoratorsOf(value);
            const matched = decorators.filter((decorator) => isInterfacesCall(decorator.expression));
            const bare = decorators.find((decorator) => isInterfacesReference(decorator.expression));

            if (bare) {
                fail(file, code, bare.start, `@${DECORATOR_NAME} must be called with interface tokens`);
            }

            if (matched.length > 0) {
                if (value.declare === true) {
                    fail(file, code, value.start, "cannot brand an ambient class");
                }

                const others = decorators.filter((decorator) => !matched.includes(decorator));
                if (others.length > 0) {
                    fail(file, code, others[0].start, `only @${DECORATOR_NAME} is supported on a class`);
                }

                const body = value.body;
                if (!isNode(body)) {
                    fail(file, code, value.start, "class body not found");
                }

                const statements = matched.map((decorator) => {
                    const expression = decorator.expression;
                    magic.remove(decorator.start, decorator.end);
                    return `${code.slice(expression.start, expression.end)}(this);`;
                });

                magic.appendLeft(body.start + 1, ` static { ${statements.join(" ")} } `);
                changed = true;
            }

            // 类装饰器已经处理完; 成员装饰器和 extends 里的类继续检查.
            for (const key of Object.keys(value)) {
                if (key === "type" || key === "start" || key === "end"
                    || key === "decorators" || key === "body") {
                    continue;
                }
                visit(value[key]);
            }
            visit(value.body);
            return;
        }

        if (value.type === "Decorator") {
            const expression = value.expression;
            if (!isNode(expression)) return;
            if (isInterfacesCall(expression) || isInterfacesReference(expression)) {
                fail(file, code, value.start, `@${DECORATOR_NAME} is only supported as a class decorator`);
            }
            visit(expression);
            return;
        }

        for (const key of Object.keys(value)) {
            if (key === "type" || key === "start" || key === "end") continue;
            visit(value[key]);
        }
    };

    visit(parsed.program);
    if (!changed) return null;

    return {
        code: magic.toString(),
        map: magic.generateMap({source: file, includeContent: true, hires: true}),
    };
}

function isSupportedFile(id: string): boolean {
    if (id.startsWith("\0")) return false;
    const file = id.split("?")[0];
    if (file.includes("/node_modules/") || file.includes("\\node_modules\\")) return false;
    if (/\.d\.[cm]?ts$/.test(file)) return false;
    return /\.(?:[cm]?ts|tsx)$/.test(file);
}

export function interfacesMacro(): Plugin {
    return {
        name: "interfaces-macro",
        enforce: "pre",
        transform(code, id) {
            if (!isSupportedFile(id)) return null;
            return transformInterfacesMacro(code, id.split("?")[0]);
        },
    };
}

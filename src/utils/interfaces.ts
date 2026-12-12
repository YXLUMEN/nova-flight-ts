const MARKER_NAMESPACE = "lumen.nf.interface.";

/**
 * 运行时接口 token
 *
 * `abstract new () => T` 让 `value instanceof Foo` 在 TS 里能收窄到 T;
 * 实际上 token 只是函数，不会被 `new`
 */
type InterfaceToken<T> = (abstract new () => T) & {
    readonly marker: symbol;
    readonly is: (value: unknown) => value is T;
    [Symbol.hasInstance](value: unknown): boolean;
};

interface InterfaceBrand {
    readonly marker: symbol;
}

type InterfacesDecorator = <T extends abstract new (...args: any[]) => any>(
    value: T,
    context?: ClassDecoratorContext<T>,
) => T;

/**
 * 创建一个接口 token. 同名接口应只创建一次; marker 使用 Symbol.for,
 * 便于 HMR / 多副本场景下保持稳定
 */
export function createInterface<T>(name: string): InterfaceToken<T> {
    const marker = Symbol.for(`${MARKER_NAMESPACE}${name}`);

    const is = (value: unknown): value is T =>
        value != null
        && (value as Record<PropertyKey, unknown>)[marker] === true;

    const token = function interfaceToken(): void {
        throw new TypeError(`Interface token "${name}" is not callable or constructible`);
    } as unknown as InterfaceToken<T>;

    Object.defineProperty(token, "marker", {value: marker});
    Object.defineProperty(token, "is", {value: is});
    Object.defineProperty(token, Symbol.hasInstance, {value: is});
    Object.freeze(token);

    return token;
}

function brand(proto: object, marker: symbol): void {
    if (marker in proto) return;

    Object.defineProperty(proto, marker, {
        value: true,
        writable: false,
        enumerable: false,
        configurable: false,
    });
}

/**
 * 不依赖 decorator 语法的入口
 *
 * `brandClass(MyClass, Foo, Bar);`
 *
 * 也可以在 class static block 里调用:
 *
 *  ``` TypeScript
 *  class MyClass implements Foo {
 *       static { brandClass(this, Foo); }
 *  }
 *  ```
 */
export function brandClass<T extends abstract new (...args: any[]) => any>(
    value: T,
    ...tokens: readonly InterfaceBrand[]
): T {
    for (const token of tokens) {
        brand(value.prototype, token.marker);
    }
    return value;
}


/**
 * 类装饰器. `@interfaces(Foo, Bar)`.
 *
 * `context` 允许手动调用 `interfaces(Foo)(MyClass)`
 */
export function interfaces(...tokens: readonly InterfaceBrand[]): InterfacesDecorator {
    return function <T extends abstract new (...args: any[]) => any>(
        value: T,
        _context?: ClassDecoratorContext<T>,
    ): T {
        return brandClass(value, ...tokens);
    };
}
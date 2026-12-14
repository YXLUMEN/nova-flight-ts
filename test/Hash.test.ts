/**
 * hash.ts 工具单元测试
 *
 * 覆盖:
 *   - hashable / hashString / hashNumber / hashFloat64 / hashBigInt /
 *     hashSymbol / hashCode
 *   - hashObject 的标量、Comparable、Date/RegExp、数组/普通对象、
 *     Map/Set、ArrayBuffer/TypedArray、循环引用
 *   - hashMap / hashSet / hashPlainObject 三个公开入口
 *
 * 契约按 hash.ts 的注释验证: 类型标签、无序容器、有序数组、
 * hashCode 优先、循环引用哨兵,以及所有结果落在 i32 范围.
 */

import {assert, describe, it} from "vitest";
import {
    hashable,
    hashBigInt,
    hashCode,
    hashFloat64,
    hashMap,
    hashNumber,
    hashObject,
    hashPlainObject,
    hashSet,
    hashString,
    hashSymbol,
} from "../src/utils/hash.ts";
import {key} from "./support/hashSupport.ts";

const I32_MIN = -0x80000000;
const I32_MAX = 0x7fffffff;

function assertI32(value: number, message = ""): void {
    assert.ok(Number.isInteger(value), `${message} expected integer, got ${value}`);
    assert.ok(value >= I32_MIN && value <= I32_MAX, `${message} out of i32: ${value}`);
}

// ---------------------------------------------------------------------------
// hashable
// ---------------------------------------------------------------------------

describe("hashable", () => {
    it("只把 hashCode 为函数的对象识别为 Comparable", () => {
        assert.equal(hashable(key(1)), true);
        assert.equal(hashable({hashCode: () => 1}), true);
        assert.equal(hashable(Object.create({hashCode: () => 1})), true, "继承的 hashCode 也算");
    });

    it("非对象、null、hashCode 非函数一律为 false", () => {
        assert.equal(hashable(null), false);
        assert.equal(hashable(undefined), false);
        assert.equal(hashable(1), false);
        assert.equal(hashable("x"), false);
        assert.equal(hashable(true), false);
        assert.equal(hashable(Symbol("x")), false);
        assert.equal(hashable({}), false);
        assert.equal(hashable({hashCode: 1}), false);
        assert.equal(hashable({hashCode: "7"}), false);
        assert.equal(hashable(new Date()), false);
    });
});

// ---------------------------------------------------------------------------
// hashString
// ---------------------------------------------------------------------------

describe("hashString", () => {
    it("空串为 0,已知值符合 Java 31 风格", () => {
        assert.equal(hashString(""), 0);
        assert.equal(hashString("\u0000"), 0);
        assert.equal(hashString("a"), 97);
        assert.equal(hashString("ab"), 3105);
        assert.equal(hashString("hello"), 99162322);
    });

    it("保留 Java String.hashCode 的已知碰撞(Aa / BB)", () => {
        assert.equal(hashString("Aa"), 2112);
        assert.equal(hashString("BB"), 2112);
        assert.equal(hashString("Aa"), hashString("BB"));
    });

    it("同串同 hash、不同串通常不同,且结果始终落在 i32", () => {
        const samples = [
            "",
            "a",
            "A",
            "hello",
            "The quick brown fox jumps over the lazy dog",
            "😀🚀",
            "\uD800",
            "\u0000\uFFFF",
            "a".repeat(1000),
        ];

        for (const sample of samples) {
            const hash = hashString(sample);
            assert.equal(hashString(sample), hash, JSON.stringify(sample));
            assertI32(hash, JSON.stringify(sample));
        }

        assert.notEqual(hashString("a"), hashString("A"));
        assert.notEqual(hashString("hello"), hashString("hello "));
    });
});

// ---------------------------------------------------------------------------
// hashNumber / hashFloat64
// ---------------------------------------------------------------------------

describe("hashNumber", () => {
    it("NaN → 0,i32 整数原样(含 -0)", () => {
        assert.equal(hashNumber(NaN), 0);
        assert.equal(hashNumber(0), 0);
        assert.equal(hashNumber(-0), 0);
        assert.equal(hashNumber(1), 1);
        assert.equal(hashNumber(-1), -1);
        assert.equal(hashNumber(I32_MAX), I32_MAX);
        assert.equal(hashNumber(I32_MIN), I32_MIN);
    });

    it("i32 之外的整数走 hashFloat64", () => {
        assert.equal(hashNumber(I32_MAX + 1), hashFloat64(I32_MAX + 1));
        assert.equal(hashNumber(I32_MIN - 1), hashFloat64(I32_MIN - 1));
        assert.equal(hashNumber(2 ** 53), hashFloat64(2 ** 53));
    });

    it("小数走 hashFloat64; ±Infinity 走字符串", () => {
        assert.equal(hashNumber(1.5), hashFloat64(1.5));
        assert.equal(hashNumber(-0.5), hashFloat64(-0.5));
        assert.equal(hashNumber(Number.MIN_VALUE), hashFloat64(Number.MIN_VALUE));
        assert.equal(hashNumber(Infinity), hashString("Infinity"));
        assert.equal(hashNumber(-Infinity), hashString("-Infinity"));
    });

    it("返回值始终是 i32", () => {
        for (const value of [
            NaN,
            Infinity,
            -Infinity,
            0,
            -0,
            1,
            -1,
            1.5,
            Number.MIN_VALUE,
            Number.MAX_VALUE,
            I32_MAX,
            I32_MIN,
            I32_MAX + 1,
            I32_MIN - 1,
        ]) {
            assertI32(hashNumber(value), String(value));
        }
    });
});

describe("hashFloat64", () => {
    it("同值稳定,1 与 1.0 一致", () => {
        assert.equal(hashFloat64(1.5), hashFloat64(1.5));
        assert.equal(hashFloat64(1), hashFloat64(1.0));
        assert.equal(hashFloat64(NaN), hashFloat64(NaN));
    });

    it("能区分 +0 / -0,且多次调用互不影响", () => {
        assert.notEqual(hashFloat64(0), hashFloat64(-0));

        const expected = hashFloat64(1.5);
        hashFloat64(2.5);
        hashFloat64(NaN);
        assert.equal(hashFloat64(1.5), expected);
    });

    it("返回值始终是 i32", () => {
        for (const value of [0, -0, 1, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_VALUE, Number.MIN_VALUE]) {
            assertI32(hashFloat64(value), String(value));
        }
    });
});

// ---------------------------------------------------------------------------
// hashBigInt / hashSymbol / hashCode
// ---------------------------------------------------------------------------

describe("hashBigInt", () => {
    it("0n / -0n 一致,正负与大整数可区分", () => {
        assert.equal(hashBigInt(0n), hashBigInt(-0n));
        assert.equal(hashBigInt(1n), hashBigInt(1n));
        assert.notEqual(hashBigInt(1n), hashBigInt(2n));
        assert.notEqual(hashBigInt(1n), hashBigInt(-1n));
        assert.notEqual(hashBigInt(0n), hashBigInt(2n ** 32n));
        assert.notEqual(hashBigInt(2n ** 32n), hashBigInt(2n ** 64n));
    });

    it("巨型 BigInt 不抛错且结果为 i32", () => {
        for (const value of [0n, 1n, -1n, 2n ** 32n, 2n ** 64n, 2n ** 200n, -(2n ** 200n)]) {
            assertI32(hashBigInt(value), String(value));
        }
    });
});

describe("hashSymbol", () => {
    it("Symbol.for 按 key 稳定", () => {
        assert.equal(hashSymbol(Symbol.for("hash-test")), hashSymbol(Symbol.for("hash-test")));
        assert.notEqual(hashSymbol(Symbol.for("hash-test")), hashSymbol(Symbol.for("other")));
    });

    it("局部 Symbol 按 description 退化(同描述同 hash)", () => {
        assert.equal(hashSymbol(Symbol("x")), hashSymbol(Symbol("x")));
        assert.notEqual(hashSymbol(Symbol("x")), hashSymbol(Symbol("y")));
        assert.equal(hashSymbol(Symbol()), hashString("local:"));
        assert.equal(hashSymbol(Symbol("")), hashString("local:"));
    });

    it("全局 Symbol 与局部 Symbol 不混淆", () => {
        assert.notEqual(hashSymbol(Symbol("x")), hashSymbol(Symbol.for("x")));
        assert.notEqual(hashSymbol(Symbol("")), hashSymbol(Symbol.for("")));
    });

    it("返回值始终是 i32", () => {
        for (const value of [Symbol("x"), Symbol(), Symbol.for("x"), Symbol.for("")]) {
            assertI32(hashSymbol(value), String(value));
        }
    });
});

describe("hashCode", () => {
    it("空数组为 0,单元素等于其 hashCode", () => {
        assert.equal(hashCode([]), 0);
        assert.equal(hashCode([key(1, 7)]), 7);
        assert.equal(hashCode([key(1, -1)]), -1);
    });

    it("按 31 累加,顺序敏感,null/undefined 记 0", () => {
        const a = key(1, 7);
        const b = key(2, 11);

        assert.equal(hashCode([a, b]), (31 * 7 + 11) | 0);
        assert.equal(hashCode([b, a]), (31 * 11 + 7) | 0);
        assert.notEqual(hashCode([a, b]), hashCode([b, a]));

        assert.equal(hashCode([null as any]), 0);
        assert.equal(hashCode([undefined as any]), 0);
        assert.equal(hashCode([a, null as any]), 31 * 7);
        assert.equal(hashCode([a, undefined as any]), 31 * 7);
    });

    it("结果强制回 i32", () => {
        assert.equal(hashCode([key(1, 0x1_0000_0001)]), 1);
        assert.equal(hashCode([key(1, I32_MAX)]), I32_MAX);
        assertI32(hashCode([key(1, I32_MAX), key(2, I32_MIN)]));
    });
});

// ---------------------------------------------------------------------------
// hashMap / hashSet / hashPlainObject 公开入口
// ---------------------------------------------------------------------------

describe("hashMap / hashSet / hashPlainObject", () => {
    it("对无环输入与 hashObject 一致", () => {
        const map = new Map<string, number>([["a", 1], ["b", 2]]);
        const set = new Set<number>([1, 2, 3]);
        const object = {a: 1, b: 2};

        assert.equal(hashMap(map), hashObject(map));
        assert.equal(hashSet(set), hashObject(set));
        assert.equal(hashPlainObject(object), hashObject(object));
    });

    it("Map / Set / 普通对象都无序,内容不同则 hash 不同", () => {
        const mapA = new Map<string, number>([["a", 1], ["b", 2]]);
        const mapB = new Map<string, number>([["b", 2], ["a", 1]]);
        assert.equal(hashMap(mapA), hashMap(mapB));
        assert.notEqual(hashMap(mapA), hashMap(new Map([["a", 1], ["b", 3]])));

        const setA = new Set<number>([1, 2, 3]);
        const setB = new Set<number>([3, 1, 2]);
        assert.equal(hashSet(setA), hashSet(setB));
        assert.notEqual(hashSet(setA), hashSet(new Set([1, 2, 4])));

        assert.equal(hashPlainObject({a: 1, b: 2}), hashPlainObject({b: 2, a: 1}));
        assert.notEqual(hashPlainObject({a: 1}), hashPlainObject({a: 2}));
    });

    it("普通对象只取自有可枚举字符串键", () => {
        const symbolKey = Symbol("hidden");
        const withSymbol = {[symbolKey]: 1};
        assert.equal(hashPlainObject(withSymbol), hashPlainObject({}));

        const nonEnumerable = {};
        Object.defineProperty(nonEnumerable, "x", {value: 1});
        assert.equal(hashPlainObject(nonEnumerable), hashPlainObject({}));
    });

    it("直接循环引用不栈溢出", () => {
        const object: any = {};
        object.self = object;
        assert.doesNotThrow(() => hashPlainObject(object));

        const map = new Map<any, any>();
        map.set("self", map);
        assert.doesNotThrow(() => hashMap(map));

        const set = new Set<any>();
        set.add(set);
        assert.doesNotThrow(() => hashSet(set));
    });
});

// ---------------------------------------------------------------------------
// hashObject - 原始值与类型标签
// ---------------------------------------------------------------------------

describe("hashObject - 原始值与类型标签", () => {
    it("同值稳定,结果始终是 i32", () => {
        for (const value of [
            null,
            undefined,
            false,
            true,
            0,
            -0,
            1,
            -1,
            NaN,
            Infinity,
            -Infinity,
            "",
            "0",
            0n,
            1n,
            Symbol("x"),
            Symbol.for("x"),
        ]) {
            const hash = hashObject(value);
            assertI32(hash, String(value));
            assert.equal(hashObject(value), hash, String(value));
        }
    });

    it("不同类型使用不同标签,不互相混淆", () => {
        const pairs: Array<[string, unknown, unknown]> = [
            ["null / undefined", null, undefined],
            ["number / string", 1, "1"],
            ["number / bigint", 1, 1n],
            ["number / boolean", 0, false],
            ["number / symbol", 1, Symbol("1")],
            ["string / boolean", "true", true],
            ["array / object", [], {}],
            ["map / set", new Map(), new Set()],
            ["date / number", new Date(0), 0],
            ["arraybuffer / typedarray", new ArrayBuffer(0), new Uint8Array(0)],
        ];

        for (const [label, left, right] of pairs) {
            assert.notEqual(hashObject(left), hashObject(right), label);
        }
    });

    it("±Infinity 可区分,NaN 稳定", () => {
        assert.notEqual(hashObject(Infinity), hashObject(-Infinity));
        assert.equal(hashObject(NaN), hashObject(NaN));
    });

    it("局部 Symbol 同描述同 hash,全局与局部可区分", () => {
        assert.equal(hashObject(Symbol("x")), hashObject(Symbol("x")));
        assert.notEqual(hashObject(Symbol("x")), hashObject(Symbol.for("x")));
    });

    it("函数按源码字符串哈希", () => {
        function plusOne(value: number): number {
            return value + 1;
        }

        function plusTwo(value: number): number {
            return value + 2;
        }

        assert.equal(hashObject(plusOne), hashObject(plusOne));
        assert.notEqual(hashObject(plusOne), hashObject(plusTwo));
        assertI32(hashObject(plusOne));
    });
});

// ---------------------------------------------------------------------------
// hashObject - Comparable
// ---------------------------------------------------------------------------

describe("hashObject - Comparable", () => {
    it("优先使用 hashCode(),忽略其他字段", () => {
        assert.equal(hashObject(key(1, 7)), 7);
        assert.equal(hashObject(key(2, 7)), 7, "同 hashCode 不同 id 视为同 hash");
        assert.equal(hashObject(key(1, -1)), -1);
    });

    it("hashCode 结果强制回 i32", () => {
        assert.equal(hashObject(key(1, 0x1_0000_0001)), 1);
        assert.equal(hashObject(key(1, I32_MAX)), I32_MAX);
        assert.equal(hashObject(key(1, 1.9)), 1);
    });

    it("hashCode 非函数时退回普通对象哈希", () => {
        const value = {hashCode: 1, a: 2};
        assert.doesNotThrow(() => hashObject(value));
        assertI32(hashObject(value));
    });
});

// ---------------------------------------------------------------------------
// hashObject - Date / RegExp
// ---------------------------------------------------------------------------

describe("hashObject - Date / RegExp", () => {
    it("Date 按时间戳,忽略额外字段", () => {
        assert.equal(hashObject(new Date(0)), hashObject(new Date(0)));
        assert.notEqual(hashObject(new Date(1)), hashObject(new Date(2)));
        assert.equal(hashObject(new Date(NaN)), hashObject(new Date(NaN)));

        const withExtra = new Date(0) as Date & { extra?: number };
        withExtra.extra = 1;
        assert.equal(hashObject(withExtra), hashObject(new Date(0)));
    });

    it("RegExp 按 source + flags,忽略 lastIndex", () => {
        assert.equal(hashObject(/a/gi), hashObject(new RegExp("a", "gi")));
        assert.notEqual(hashObject(/a/g), hashObject(/a/i));
        assert.notEqual(hashObject(/a/g), hashObject(/b/g));

        const regex = /a/g;
        regex.lastIndex = 10;
        assert.equal(hashObject(regex), hashObject(/a/g));
    });
});

// ---------------------------------------------------------------------------
// hashObject - 数组与普通对象
// ---------------------------------------------------------------------------

describe("hashObject - 数组与普通对象", () => {
    it("数组有序,长度参与; 空洞与 undefined 等价", () => {
        assert.equal(hashObject([1, 2]), hashObject([1, 2]));
        assert.notEqual(hashObject([1, 2]), hashObject([2, 1]));
        assert.notEqual(hashObject([1]), hashObject([1, 2]));
        assert.notEqual(hashObject([1, [2, 3]]), hashObject([1, [3, 2]]));

        const sparse = new Array(1);
        assert.equal(hashObject(sparse), hashObject([undefined]));
    });

    it("数组额外属性不参与", () => {
        const array: any[] & { extra?: string } = [1];
        array.extra = "ignored";
        assert.equal(hashObject(array), hashObject([1]));
    });

    it("普通对象键顺序无关,内容不同则 hash 不同", () => {
        assert.equal(hashObject({a: 1, b: 2}), hashObject({b: 2, a: 1}));
        assert.notEqual(hashObject({a: 1}), hashObject({a: 2}));
        assert.notEqual(hashObject({a: 1}), hashObject({a: 1, b: 2}));
        assert.equal(hashObject({a: {x: 1, y: 2}}), hashObject({a: {y: 2, x: 1}}));
    });

    it("只取自有可枚举字符串键", () => {
        const symbolKey = Symbol("hidden");
        assert.equal(hashObject({[symbolKey]: 1}), hashObject({}));

        const nonEnumerable = {};
        Object.defineProperty(nonEnumerable, "x", {value: 1});
        assert.equal(hashObject(nonEnumerable), hashObject({}));
    });

    it("原型构造器名参与,类实例可区分", () => {
        class A {
            public readonly x: number = 1;
        }

        class B {
            public readonly x: number = 1;
        }

        assert.equal(hashObject(new A()), hashObject(new A()));
        assert.notEqual(hashObject(new A()), hashObject(new B()));
        assert.notEqual(hashObject(new A()), hashObject({x: 1}));
    });

    it("null 原型对象与普通对象在相同键下一致", () => {
        const bare = Object.assign(Object.create(null), {a: 1});
        assert.equal(hashObject(bare), hashObject({a: 1}));
    });

    it("包装对象与原始值不同", () => {
        assert.notEqual(hashObject(new Number(1)), hashObject(1));
        assert.notEqual(hashObject(new String("a")), hashObject("a"));
    });
});

// ---------------------------------------------------------------------------
// hashObject - Map / Set
// ---------------------------------------------------------------------------

describe("hashObject - Map / Set", () => {
    it("Map 无序,内容不同则 hash 不同", () => {
        const left = new Map<string, number>([["a", 1], ["b", 2]]);
        const right = new Map<string, number>([["b", 2], ["a", 1]]);

        assert.equal(hashObject(left), hashObject(right));
        assert.notEqual(hashObject(left), hashObject(new Map([["a", 1], ["b", 3]])));
        assert.notEqual(hashObject(left), hashObject(new Map([["a", 1]])));
    });

    it("Map 的对象键/值按结构哈希", () => {
        assert.equal(
            hashObject(new Map([[{a: 1}, "v"]])),
            hashObject(new Map([[{a: 1}, "v"]])),
        );
        assert.notEqual(
            hashObject(new Map([[{a: 1}, "v"]])),
            hashObject(new Map([[{a: 2}, "v"]])),
        );
    });

    it("Set 无序,内容不同则 hash 不同", () => {
        assert.equal(hashObject(new Set([1, 2, 3])), hashObject(new Set([3, 1, 2])));
        assert.notEqual(hashObject(new Set([1, 2, 3])), hashObject(new Set([1, 2, 4])));
        assert.notEqual(hashObject(new Set()), hashObject(new Set([undefined])));
    });

    it("Set 的对象元素按结构哈希", () => {
        assert.equal(hashObject(new Set([{a: 1}])), hashObject(new Set([{a: 1}])));
        assert.notEqual(hashObject(new Set([{a: 1}])), hashObject(new Set([{a: 2}])));
    });

    it("嵌套 Map / Set 的顺序仍然无关", () => {
        const left = new Map([["outer", new Set([1, 2])]]);
        const right = new Map([["outer", new Set([2, 1])]]);
        assert.equal(hashObject(left), hashObject(right));
    });
});

// ---------------------------------------------------------------------------
// hashObject - ArrayBuffer / TypedArray
// ---------------------------------------------------------------------------

describe("hashObject - ArrayBuffer / TypedArray", () => {
    it("ArrayBuffer 按字节和长度", () => {
        const left = new Uint8Array([1, 2, 3]).buffer;
        const right = new Uint8Array([1, 2, 3]).buffer;

        assert.equal(hashObject(left), hashObject(right));
        assert.notEqual(hashObject(left), hashObject(new Uint8Array([1, 2, 4]).buffer));
        assert.notEqual(hashObject(new ArrayBuffer(1)), hashObject(new ArrayBuffer(2)));
    });

    it("TypedArray 有序,类型名参与", () => {
        assert.equal(hashObject(new Uint8Array([1, 2, 3])), hashObject(new Uint8Array([1, 2, 3])));
        assert.notEqual(hashObject(new Uint8Array([1, 2])), hashObject(new Uint8Array([2, 1])));
        assert.notEqual(hashObject(new Uint8Array([1, 2, 3])), hashObject(new Uint8Array([1, 2])));
        assert.notEqual(hashObject(new Uint8Array([1, 2, 3])), hashObject(new Int8Array([1, 2, 3])));
    });

    it("视图只按自身 byteOffset / byteLength 的字节哈希", () => {
        const backing = new Uint8Array([0, 1, 2, 3]);
        const view = new Uint8Array(backing.buffer, 1, 2);

        assert.equal(hashObject(view), hashObject(new Uint8Array([1, 2])));
    });

    it("DataView 与同字节的 Uint8Array 因类型标签不同而不同", () => {
        const buffer = new Uint8Array([1, 2, 3]).buffer;
        const view = new DataView(buffer);

        assert.equal(hashObject(view), hashObject(new DataView(new Uint8Array([1, 2, 3]).buffer)));
        assert.notEqual(hashObject(view), hashObject(new Uint8Array([1, 2, 3])));
    });
});

// ---------------------------------------------------------------------------
// hashObject - 循环引用与确定性
// ---------------------------------------------------------------------------

describe("hashObject - 循环引用与确定性", () => {
    it("对象自引用不栈溢出,同结构 cycles 同 hash", () => {
        const a: any = {};
        a.self = a;

        const b: any = {};
        b.self = b;

        assert.doesNotThrow(() => hashObject(a));
        assert.equal(hashObject(a), hashObject(b));
    });

    it("数组 / Map / Set 自引用不栈溢出", () => {
        const array: any[] = [];
        array.push(array);
        assert.doesNotThrow(() => hashObject(array));

        const map = new Map<any, any>();
        map.set("self", map);
        assert.doesNotThrow(() => hashObject(map));

        const set = new Set<any>();
        set.add(set);
        assert.doesNotThrow(() => hashObject(set));
    });

    it("多对象互环也不栈溢出", () => {
        const left: any = {};
        const right: any = {};
        left.next = right;
        right.next = left;

        assert.doesNotThrow(() => hashObject(left));
        assert.doesNotThrow(() => hashObject(right));
        assert.equal(hashObject(left), hashObject(right));
    });

    it("混合嵌套结构稳定且结果 i32", () => {
        const value = {
            array: [1, {nested: true}, "x"],
            map: new Map<string, unknown>([["date", new Date(0)], ["set", new Set([1, 2, 3])]]),
            buffer: new Uint8Array([7, 8, 9]).buffer,
            compare: key(1, 7),
        };

        const hash = hashObject(value);
        assertI32(hash);
        assert.equal(hashObject(value), hash);
    });

    it("所有公开入口都返回 i32", () => {
        assertI32(hashString("i32"));
        assertI32(hashNumber(1.5));
        assertI32(hashFloat64(1.5));
        assertI32(hashBigInt(2n ** 70n));
        assertI32(hashSymbol(Symbol("i32")));
        assertI32(hashCode([key(1)]));
        assertI32(hashMap(new Map([["a", 1]])));
        assertI32(hashSet(new Set([1, 2])));
        assertI32(hashPlainObject({a: 1}));
        assertI32(hashObject({a: 1}));
    });
});

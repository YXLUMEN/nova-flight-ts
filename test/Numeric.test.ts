/**
 * numeric 饱和 / 绕回工具单元测试(vitest)
 *
 * 覆盖: saturationTo 的夹紧边界与值域不变式 / 向零截断(与 wrappingTo 的位运算一致)/
 * -0 归一化 / 非有限与 subnormal 输入 / DOUBLE 分支 / checkOf 与 saturationTo 的互补关系 /
 * checkOrThrow 的抛错契约 / wrappingTo 的绕回语义(BigInt 参考实现交叉验证)/
 * 导出常量自洽 / 溢出场景 / saturationTo 的幂等性与"wrap 后饱和不变"性质.
 */

import {assert, describe, expect, it} from "vitest";
import {
    checkOf,
    checkOrThrow,
    MAX_I16,
    MAX_I32,
    MAX_I8,
    MAX_U16,
    MAX_U32,
    MAX_U8,
    MIN_I16,
    MIN_I32,
    MIN_I8,
    NumericType,
    saturationTo,
    wrappingTo,
} from "../src/utils/math/numeric.ts";
import {mulberry32} from "./support/general.ts";

interface IntCase {
    readonly label: string;
    readonly type: NumericType;
    readonly min: number;
    readonly max: number;
    /** 位宽, 用于 BigInt 参考实现 */
    readonly bits: 8 | 16 | 32;
    readonly signed: boolean;
}

const INT_CASES: readonly IntCase[] = [
    {label: "INT8", type: NumericType.INT8, min: MIN_I8, max: MAX_I8, bits: 8, signed: true},
    {label: "UINT8", type: NumericType.UINT8, min: 0, max: MAX_U8, bits: 8, signed: false},
    {label: "INT16", type: NumericType.INT16, min: MIN_I16, max: MAX_I16, bits: 16, signed: true},
    {label: "UINT16", type: NumericType.UINT16, min: 0, max: MAX_U16, bits: 16, signed: false},
    {label: "INT32", type: NumericType.INT32, min: MIN_I32, max: MAX_I32, bits: 32, signed: true},
    {label: "UINT32", type: NumericType.UINT32, min: 0, max: MAX_U32, bits: 32, signed: false},
];

/**
 * 绕回的参考实现: 先向零截断, 再对 2^bits 取模(负数补到正区间), 最后按有无符号解释.
 * 与 wrappingTo 的位运算写法完全独立, 用来交叉验证.
 */
function referenceWrap(v: number, bits: number, signed: boolean): number {
    const mod = 1n << BigInt(bits);
    const half = mod >> 1n;
    let r = BigInt(Math.trunc(v)) % mod;
    if (r < 0n) r += mod;
    if (signed && r >= half) r -= mod;
    return Number(r);
}

// 1. 夹紧边界

describe("saturationTo 夹紧边界", () => {
    for (const {label, type, min, max} of INT_CASES) {
        it(`${label} 的上下界与越界输入`, () => {
            assert.strictEqual(saturationTo(min, type), min, `${label}: min 应原样返回`);
            assert.strictEqual(saturationTo(max, type), max, `${label}: max 应原样返回`);
            assert.strictEqual(saturationTo(max + 1, type), max, `${label}: max+1 应夹到 max`);
            assert.strictEqual(saturationTo(max + 100_000, type), max, `${label}: 远上溢应夹到 max`);
            assert.strictEqual(saturationTo(max * 1e6, type), max, `${label}: 巨量上溢应夹到 max`);
            assert.strictEqual(saturationTo(min - 1, type), min, `${label}: min-1 应夹到 min`);
            assert.strictEqual(saturationTo(min - 100_000, type), min, `${label}: 远下溢应夹到 min`);
            // ±Infinity 也走夹紧, 而不是返回 Infinity
            assert.strictEqual(saturationTo(Infinity, type), max, `${label}: +Infinity 应夹到 max`);
            assert.strictEqual(saturationTo(-Infinity, type), min, `${label}: -Infinity 应夹到 min`);
        });

        it(`${label} 的返回值恒为整数且落在 [min, max]`, () => {
            const rand = mulberry32(0x5EED);
            for (let i = 0; i < 1000; i++) {
                // 采样范围覆盖两侧越界: (-2(max+1), 2(max+1))
                const v = (rand() * 2 - 1) * (max + 1) * 2;
                const actual = saturationTo(v, type);
                assert.ok(Number.isInteger(actual), `${label}: ${v} 的饱和结果不是整数`);
                assert.ok(actual >= min && actual <= max, `${label}: ${actual} 越出 [${min}, ${max}]`);
            }
        });
    }

    it("NaN 整数返回 0, 浮点透传", () => {
        for (const {label, type} of INT_CASES) {
            assert.ok(Object.is(0, saturationTo(NaN, type)), `${label}: NaN 应归一成 0`);
        }
        assert.ok(Number.isNaN(saturationTo(NaN, NumericType.DOUBLE)));
    });
});

// 2. 向零截断

describe("saturationTo 向零截断", () => {
    // 负小数是 floor 与 trunc 唯一的分歧点
    const CASES: ReadonlyArray<{ label: string; v: number; type: NumericType; expected: number }> = [
        {label: "INT8", v: -1.9, type: NumericType.INT8, expected: -1},
        {label: "INT16", v: -1.5, type: NumericType.INT16, expected: -1},
        {label: "INT32", v: -1.9, type: NumericType.INT32, expected: -1},
        {label: "INT8", v: -127.9, type: NumericType.INT8, expected: -127},
        {label: "INT8", v: -0.5, type: NumericType.INT8, expected: 0},
        {label: "UINT8", v: -0.0001, type: NumericType.UINT8, expected: 0},
        {label: "UINT32", v: -0.5, type: NumericType.UINT32, expected: 0},
        {label: "INT8", v: 1.9, type: NumericType.INT8, expected: 1},
        {label: "INT8", v: 127.9, type: NumericType.INT8, expected: 127},
        {label: "INT32", v: 3.99, type: NumericType.INT32, expected: 3},
    ];

    for (const {label, v, type, expected} of CASES) {
        it(`${v} (${label}) → ${expected}`, () => {
            const actual = saturationTo(v, type);
            assert.strictEqual(actual, expected, `${v} 的饱和结果应为 ${expected}`);
            if (v < 0 && !Number.isInteger(v)) {
                // 回归断言: floor 会在负小数上多减一
                assert.notEqual(actual, Math.floor(v), `${v} 走了 floor(${Math.floor(v)}), 应为向零截断`);
            }
        });
    }

    it("负小数不会走 floor(-1.9 不再是 -2)", () => {
        assert.strictEqual(Math.floor(-1.9), -2, "前提: floor(-1.9) 是 -2");
        assert.strictEqual(saturationTo(-1.9, NumericType.INT8), -1);
        assert.strictEqual(saturationTo(-1.9, NumericType.INT32), -1);
    });

    it("subnormal 输入截断成 0(不产生 -0)", () => {
        for (const {type, label} of INT_CASES) {
            assert.ok(Object.is(saturationTo(Number.MIN_VALUE, type), 0), `${label}: 5e-324 应截断成 +0`);
            assert.ok(Object.is(saturationTo(-Number.MIN_VALUE, type), 0), `${label}: -5e-324 应截断成 +0`);
        }
    });

    it("不返回 -0", () => {
        const probes: ReadonlyArray<{ label: string; v: number; type: NumericType }> = [
            {label: "INT8", v: -0.5, type: NumericType.INT8},
            {label: "INT16", v: -0.4, type: NumericType.INT16},
            {label: "INT32", v: -0.4, type: NumericType.INT32},
            {label: "UINT8", v: -0.4, type: NumericType.UINT8},
            {label: "UINT32", v: -0.4, type: NumericType.UINT32},
        ];
        for (const {label, v, type} of probes) {
            const actual = saturationTo(v, type);
            assert.ok(!Object.is(actual, -0), `${v} (${label}) 返回了 -0`);
            assert.strictEqual(actual, 0, `${v} (${label}) 应返回 0`);
        }
    });

    it("整数输入原样返回", () => {
        for (const {type, min, max} of INT_CASES) {
            for (const v of [min, min + 1, 0, max - 1, max].filter(v => v >= min && v <= max)) {
                assert.strictEqual(saturationTo(v, type), v, `${v} 不应被改变`);
            }
        }
    });
});

// 3. 与 wrappingTo 一致,范围内两者必须同结果

describe("saturationTo 与 wrappingTo 在范围内的等价性", () => {
    for (const {label, type, min, max} of INT_CASES) {
        it(`${label} 的范围内小数与整数都与 wrappingTo 一致`, () => {
            const probes = [
                min, min + 0.5, min + 0.9, -1.9, -0.5, 0, 0.5, 1.9, max - 0.9, max - 0.5, max,
            ].filter(v => v >= min && v <= max);
            for (const v of probes) {
                assert.strictEqual(
                    saturationTo(v, type),
                    wrappingTo(v, type),
                    `${label}: ${v} 上 saturationTo 与 wrappingTo 不一致`,
                );
            }
        });

        it(`${label} 的随机范围内采样与 wrappingTo 一致(3000 次)`, () => {
            const rand = mulberry32(0xC0FFEE);
            for (let i = 0; i < 3000; i++) {
                // [min, max + 1): 截断后必然落在 [min, max], 不会触发夹紧
                const v = min + rand() * (max - min + 1);
                const expected = wrappingTo(v, type);
                const actual = saturationTo(v, type);
                assert.strictEqual(actual, expected, `${label}: ${v} 上 ${actual} ≠ wrappingTo ${expected}`);
            }
        });
    }
});

// 4. 幂等性与 wrap 后不变

describe("saturationTo 幂等性", () => {
    for (const {label, type, min, max} of INT_CASES) {
        it(`${label} 饱和两次等于饱和一次`, () => {
            const probes = [min - 1000, min - 0.5, min, -1.9, 0, 1.9, max, max + 0.5, max + 1000];
            for (const v of probes) {
                const once = saturationTo(v, type);
                assert.strictEqual(saturationTo(once, type), once, `${label}: 对 ${v} 不是幂等的`);
            }
        });

        it(`${label} wrappingTo 之后再饱和不改变结果`, () => {
            const rand = mulberry32(0xBEEF);
            for (let i = 0; i < 500; i++) {
                const v = min + rand() * (max - min + 1);
                const wrapped = wrappingTo(v, type);
                assert.strictEqual(saturationTo(wrapped, type), wrapped, `${label}: ${v} 的绕回结果被饱和改动`);
            }
        });
    }
});

// 5. DOUBLE 分支

describe("saturationTo DOUBLE", () => {
    it("有限值恒等(负数不再被 Number.MIN_VALUE 吞掉)", () => {
        const values = [
            0, -0, 1, -1, 1.5, -1.5, Number.MIN_VALUE, -Number.MIN_VALUE,
            Number.MAX_VALUE, -Number.MAX_VALUE, 1e-300, -1e-300,
        ];
        for (const v of values) {
            // 必须用 Object.is: 严格相等分不出 -0 与 +0, 钉不住符号位
            assert.ok(
                Object.is(saturationTo(v, NumericType.DOUBLE), v),
                `DOUBLE: ${v} 不应被改动(含符号位)`,
            );
        }
    });

    it("保留 -0 的符号位: DOUBLE 的合法表示, 规整交给上层", () => {
        assert.ok(
            Object.is(saturationTo(-0, NumericType.DOUBLE), -0),
            "saturationTo 应把 -0 原样透传, 而不是折成 +0",
        );
        // 对照. 整型没有 -0 这个概念, 必须归一
        assert.ok(Object.is(saturationTo(-0, NumericType.INT8), 0), "INT8 的 -0 应归一成 +0");
        assert.ok(!Object.is(saturationTo(-0, NumericType.INT8), -0), "INT8 不应返回 -0");
    });

    it("-1 不会被夹成 5e-324", () => {
        assert.strictEqual(saturationTo(-1, NumericType.DOUBLE), -1);
        assert.notEqual(saturationTo(-1, NumericType.DOUBLE), Number.MIN_VALUE);
    });

    it("±Infinity 夹到有限边界, NaN 透传", () => {
        // IEEE-754 binary64 的上界就是 ±MAX_VALUE, 再往上是 ±Infinity;
        // 这里表达有限值的范围
        assert.strictEqual(saturationTo(Infinity, NumericType.DOUBLE), Number.MAX_VALUE);
        assert.strictEqual(saturationTo(-Infinity, NumericType.DOUBLE), -Number.MAX_VALUE);
        assert.ok(Number.isNaN(saturationTo(NaN, NumericType.DOUBLE)));
    });

    it("2^53 以上的有限 double 原样通过", () => {
        for (const v of [2 ** 53, 2 ** 53 + 2, -(2 ** 53 + 2)]) {
            assert.ok(Object.is(saturationTo(v, NumericType.DOUBLE), v), `DOUBLE: ${v} 应原样返回`);
        }
    });
});

// 6. checkOf 与 saturationTo 互补

describe("checkOf", () => {
    it("范围内整数原样返回, 小数与越界返回 null", () => {
        assert.strictEqual(checkOf(127, NumericType.INT8), 127);
        assert.strictEqual(checkOf(-128, NumericType.INT8), -128);
        assert.strictEqual(checkOf(1.5, NumericType.INT8), null);
        assert.strictEqual(checkOf(128, NumericType.INT8), null);
        assert.strictEqual(checkOf(MAX_U32, NumericType.UINT32), MAX_U32);
        assert.strictEqual(checkOf(-1, NumericType.UINT32), null);
    });

    for (const {label, type, min, max} of INT_CASES) {
        it(`${label} 的边界值: 两端接受, 再外一步与小数为 null`, () => {
            assert.strictEqual(checkOf(min, type), min, `${label}: min 应接受`);
            assert.strictEqual(checkOf(max, type), max, `${label}: max 应接受`);
            assert.strictEqual(checkOf(min - 1, type), null, `${label}: min-1 应拒绝`);
            assert.strictEqual(checkOf(max + 1, type), null, `${label}: max+1 应拒绝`);
            assert.strictEqual(checkOf(min + 0.5, type), null, `${label}: 小数应拒绝`);
            assert.strictEqual(checkOf(0.5, type), null, `${label}: 0.5 应拒绝`);
        });
    }

    it("非有限输入一律拒绝", () => {
        for (const {label, type} of INT_CASES) {
            assert.strictEqual(checkOf(NaN, type), null, `${label}: NaN`);
            assert.strictEqual(checkOf(Infinity, type), null, `${label}: +Infinity`);
            assert.strictEqual(checkOf(-Infinity, type), null, `${label}: -Infinity`);
        }
    });

    it("DOUBLE 接受全部有限 double(含 0 与负数)", () => {
        for (const v of [0, -0, -1, -1.5, 1e-300, Number.MIN_VALUE, -Number.MIN_VALUE,
            Number.MAX_VALUE, -Number.MAX_VALUE, 2 ** 53]) {
            // 区分 -0 与 +0
            assert.ok(
                Object.is(checkOf(v, NumericType.DOUBLE), v),
                `DOUBLE: ${v} 被误判为不安全或被改动(含符号位)`,
            );
        }
    });

    it("整型的 -0 归一成 +0", () => {
        for (const {label, type} of INT_CASES) {
            assert.ok(
                Object.is(checkOf(-0, type), 0),
                `${label}: checkOf(-0) 应返回 +0, 实际返回了 ${Object.is(checkOf(-0, type), -0) ? "-0" : "非零值"}`,
            );
        }
    });

    it("DOUBLE 拒绝 NaN 与 ±Infinity", () => {
        assert.strictEqual(checkOf(NaN, NumericType.DOUBLE), null);
        assert.strictEqual(checkOf(Infinity, NumericType.DOUBLE), null);
        assert.strictEqual(checkOf(-Infinity, NumericType.DOUBLE), null);
    });

    it("互补关系: checkOf(v) 非 null ⇔ saturationTo(v) 就是 v 本身", () => {
        const rand = mulberry32(0x1DEA);
        for (const {label, type, min, max} of INT_CASES) {
            for (let i = 0; i < 400; i++) {
                // 一半落在范围内, 一半故意越界 + 掺入小数
                const base = i % 2 === 0 ? min + rand() * (max - min + 1) : (rand() * 2 - 1) * (max + 1) * 2;
                const v = i % 3 === 0 ? Math.trunc(base) : base;
                const ok = checkOf(v, type) !== null;
                const satIdentity = saturationTo(v, type) === v;
                assert.strictEqual(ok, satIdentity, `${label}: ${v} 的 checkOf 与 saturationTo 不同口径`);
            }
        }
    });
});

// 7. checkOrThrow 的抛错契约

describe("checkOrThrow", () => {
    it("范围内整数原样返回(含归一后的 -0)", () => {
        assert.strictEqual(checkOrThrow(0, NumericType.INT8), 0);
        assert.strictEqual(checkOrThrow(MAX_I8, NumericType.INT8), MAX_I8);
        assert.strictEqual(checkOrThrow(MIN_I16, NumericType.INT16), MIN_I16);
        assert.strictEqual(checkOrThrow(MAX_U32, NumericType.UINT32), MAX_U32);
        assert.ok(Object.is(checkOrThrow(-0, NumericType.INT32), 0), "checkOrThrow(-0) 应归一成 +0");
    });

    it("越界与小数抛 RangeError, 信息里带原值与类型", () => {
        const bad: ReadonlyArray<{ v: number; type: NumericType; label: string }> = [
            {v: MAX_I8 + 1, type: NumericType.INT8, label: "INT8 max+1"},
            {v: MIN_I8 - 1, type: NumericType.INT8, label: "INT8 min-1"},
            {v: 1.5, type: NumericType.INT32, label: "INT32 小数"},
            {v: -0.5, type: NumericType.UINT8, label: "UINT8 负数小数"},
            {v: NaN, type: NumericType.INT16, label: "NaN"},
            {v: Infinity, type: NumericType.DOUBLE, label: "DOUBLE +Infinity"},
        ];
        for (const {v, type, label} of bad) {
            // 注意: 不用 assert.throws(fn, RangeError, msg) —— chai 的第三个参数是
            // errMsgMatcher(消息匹配器)而不是失败提示, 会额外要求消息内容.
            let caught: unknown;
            try {
                checkOrThrow(v, type);
            } catch (e) {
                caught = e;
            }
            assert.ok(caught instanceof RangeError, `${label}: 应抛 RangeError, 实际抛出 ${String(caught)}`);
            const message = (caught as Error).message;
            assert.ok(message.startsWith("unsafe "), `${label}: 错误信息应以 unsafe 开头, 实际为 ${message}`);
            assert.ok(message.includes(String(v)), `${label}: 错误信息应包含原值 ${v}, 实际为 ${message}`);
        }
    });

    it("DOUBLE 的合法值不抛错", () => {
        for (const v of [0, -0, -1.5, Number.MAX_VALUE, Number.MIN_VALUE]) {
            assert.ok(Object.is(checkOrThrow(v, NumericType.DOUBLE), v), `DOUBLE: ${v} 不应抛错或被改动`);
        }
    });
});

// 8. wrappingTo 的绕回语义

describe("wrappingTo", () => {
    const VECTORS: ReadonlyArray<{ label: string; v: number; type: NumericType; expected: number }> = [
        {label: "INT8", v: 128, type: NumericType.INT8, expected: -128},
        {label: "INT8", v: 255, type: NumericType.INT8, expected: -1},
        {label: "INT8", v: -129, type: NumericType.INT8, expected: 127},
        {label: "UINT8", v: 256, type: NumericType.UINT8, expected: 0},
        {label: "UINT8", v: -1, type: NumericType.UINT8, expected: MAX_U8},
        {label: "INT16", v: 32768, type: NumericType.INT16, expected: MIN_I16},
        {label: "UINT16", v: 65536, type: NumericType.UINT16, expected: 0},
        {label: "UINT16", v: -1, type: NumericType.UINT16, expected: MAX_U16},
        {label: "INT32", v: 2 ** 31, type: NumericType.INT32, expected: MIN_I32},
        {label: "INT32", v: -1, type: NumericType.INT32, expected: -1},
        {label: "UINT32", v: -1, type: NumericType.UINT32, expected: MAX_U32},
        {label: "UINT32", v: 2 ** 32, type: NumericType.UINT32, expected: 0},
        {label: "UINT32", v: -0.5, type: NumericType.UINT32, expected: 0},
    ];

    for (const {label, v, type, expected} of VECTORS) {
        it(`${v} (${label}) 绕回成 ${expected}`, () => {
            assert.strictEqual(wrappingTo(v, type), expected);
        });
    }

    it("DOUBLE 分支恒等(不做任何掩码)", () => {
        for (const v of [0, -0, 1.5, -1.5, 1e300, -1e300, Number.MAX_VALUE]) {
            assert.ok(Object.is(wrappingTo(v, NumericType.DOUBLE), v), `DOUBLE: ${v} 不应被改动`);
        }
    });

    it("与 BigInt 参考实现一致(随机值, 含小数与巨量)", () => {
        const rand = mulberry32(0xBADF00D);
        const extremes = [0, 1, -1, 1e21, -1e21, 1e300, -1e300, 2 ** 53 + 2, -(2 ** 53 + 2)];
        for (const {label, type, bits, signed} of INT_CASES) {
            const probes: number[] = [...extremes];
            for (let i = 0; i < 300; i++) {
                probes.push((rand() * 2 - 1) * 1e6);
                probes.push(Math.trunc((rand() * 2 - 1) * 1e9));
            }
            for (const v of probes) {
                const actual = wrappingTo(v, type);
                const expected = referenceWrap(v, bits, signed);
                assert.strictEqual(actual, expected, `${label}: ${v} 绕回 ${actual} ≠ 参考 ${expected}`);
            }
        }
    });
});

// 9. 常量自洽

describe("常量", () => {
    it("MAX 是 2^n - 1, MIN_I 是 -2^(n-1)", () => {
        assert.strictEqual(MAX_I8, 2 ** 7 - 1);
        assert.strictEqual(MIN_I8, -(2 ** 7));
        assert.strictEqual(MAX_U8, 2 ** 8 - 1);
        assert.strictEqual(MAX_I16, 2 ** 15 - 1);
        assert.strictEqual(MIN_I16, -(2 ** 15));
        assert.strictEqual(MAX_U16, 2 ** 16 - 1);
        assert.strictEqual(MAX_I32, 2 ** 31 - 1);
        assert.strictEqual(MIN_I32, -(2 ** 31));
        assert.strictEqual(MAX_U32, 2 ** 32 - 1);
    });
});

// 10. 溢出场景 

describe("饱和加法的溢出场景", () => {
    it("溢出后夹紧", () => {
        assert.strictEqual(saturationTo(MAX_I8 + 1, NumericType.INT8), MAX_I8);
        assert.strictEqual(saturationTo(MAX_I8 + MAX_I8, NumericType.INT8), MAX_I8);
        assert.strictEqual(saturationTo(MIN_I8 - 1, NumericType.INT8), MIN_I8);
        assert.strictEqual(saturationTo(MIN_I8 + MIN_I8, NumericType.INT8), MIN_I8);
        assert.strictEqual(saturationTo(MAX_U16 + 1, NumericType.UINT16), MAX_U16);
        assert.strictEqual(saturationTo(-1 + 1, NumericType.UINT32), 0);
        assert.strictEqual(saturationTo(MAX_I32 + MAX_I32, NumericType.INT32), MAX_I32);
    });

    it("范围内正常相加, 小数沿用向零截断", () => {
        assert.strictEqual(saturationTo(1 + 2, NumericType.INT32), 3);
        assert.strictEqual(saturationTo(-1.9, NumericType.INT8), -1);
        assert.strictEqual(saturationTo(0.5 + 1.4, NumericType.INT16), 1);
    });
});

describe("数值常量正确", () => {
    it('负值正确', () => {
        expect(MIN_I8).toBe(-(2 ** 7));
        expect(MIN_I16).toBe(-(2 ** 15));
        expect(MIN_I32).toBe(-(2 ** 31));
    });

    it('正值正确', () => {
        expect(MAX_I8).toBe(2 ** 7 - 1);
        expect(MAX_I16).toBe(2 ** 15 - 1);
        expect(MAX_I32).toBe(2 ** 31 - 1);
    });

    it('无符号整数正确', () => {
        expect(MAX_U8).toBe(2 ** 8 - 1);
        expect(MAX_U16).toBe(2 ** 16 - 1);
        expect(MAX_U32).toBe(2 ** 32 - 1);
    });
});
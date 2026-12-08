/**
 * Seed 单元测试 (vitest)
 *
 * 覆盖：
 *   构造与参数校验 / 96 bit 熵的编码与检视 (toBigInt/toWords/toString) /
 *   fromString 的解析与边界 / expand 的确定性与非退化 /
 *   不同种子与不同 stream 的统计独立性 / 相邻种子与单 bit 扰动雪崩 /
 *   20 万连续种子的状态无碰撞 / generate() 的熵范围 / expand 参数校验.
 *
 * 说明：除 generate() 的三条断言外, 本文件的阈值都是对"固定种子的确定性输出"下的判断,
 * 换实现就会失败 —— 这正是回归测试想要的效果, 而不是概率性 flaky.
 */

import {assert, describe, expect, it} from "vitest";
import {Seed} from "../src/utils/math/random/Seed.ts";
import {describeDiff, type DiffStats, diffWords} from "./support/randomFixtures.ts";

// ---------------------------------------------------------------------------
// 局部夹具
// ---------------------------------------------------------------------------

/** 两个统计无关的流在 16 个字 (512 bit) 上的经验区间：≈256 ± 8.5σ */
const UNRELATED_16_MIN = 160;
const UNRELATED_16_MAX = 352;

/** 两个统计无关的流在 4 个字 (128 bit) 上的经验区间 */
const UNRELATED_4_MIN = 20;

/** 取 (seed, stream) 的 n 个展开字, 与另一组比较 */
function compare(a: Seed, streamA: number, b: Seed, streamB: number, words = 16): DiffStats {
    return diffWords(a.expand(words, streamA), b.expand(words, streamB));
}

/** 断言两组输出"统计无关"：没有完全相同的字, 且汉明距离落在经验区间内 */
function assertUnrelated(label: string, stats: DiffStats, min: number, max: number): void {
    assert.strictEqual(stats.eq, 0, describeDiff(label, stats));
    assert.ok(stats.diff > min && stats.diff < max, describeDiff(label, stats));
}

// ---------------------------------------------------------------------------
// 1. 构造与类型
// ---------------------------------------------------------------------------

describe("Seed · 构造与参数校验", () => {
    it("number 种子按原值保留", () => {
        assert.strictEqual(new Seed(1).toBigInt(), 1n);
        assert.strictEqual(new Seed(0).toBigInt(), 0n);
        assert.strictEqual(new Seed(123456789).toBigInt(), 123456789n);
    });

    it("bigint 种子按原值保留 (超过 2^53 也精确) ", () => {
        const seed = 2n ** 60n + 7n;
        assert.strictEqual(new Seed(seed).toBigInt(), seed);
    });

    it('uint32 种子保留', () => {
        const seed = new Uint32Array([1, 2, 3]);
        expect(seed).toStrictEqual(new Seed(seed).toWords());
    });

    it("uint32 种子的 w2 高 16 bit 也保留 (96 bit 全宽) ", () => {
        const seed = new Seed(new Uint32Array([1, 2, 0xFFFF0000]));
        assert.strictEqual(seed.toBigInt(), 1n | (2n << 32n) | (0xFFFF0000n << 64n));
        assert.deepEqual(Array.from(seed.toWords()), [1, 2, 0xFFFF0000]);
        assert.strictEqual(new Seed(seed.toBigInt()).equals(seed), true);
    });

    it("超过 96 bit 的种子只保留低 96 bit", () => {
        assert.strictEqual(new Seed((1n << 96n) | 5n).toBigInt(), 5n);
        assert.strictEqual(new Seed((1n << 100n) | (1n << 95n)).toBigInt(), 1n << 95n);
    });

    it("uint32 数组长度不是 3 时报错", () => {
        assert.throws(() => new Seed(new Uint32Array(2)), /length must be 3/);
        assert.throws(() => new Seed(new Uint32Array(4)), /length must be 3/);
    });

    it("非安全整数种子报错", () => {
        assert.throws(() => new Seed(2 ** 53), /safe integer/);
    });

    it("负数种子报错", () => {
        assert.throws(() => new Seed(-1), /non-negative/);
        assert.throws(() => new Seed(-1n), /non-negative/);
    });

    it("非 number / bigint 的类型报错", () => {
        assert.throws(() => new Seed("ABC" as unknown as number), /number, bigint or Uint32Array/);
        assert.throws(() => new Seed(undefined as unknown as number), /number, bigint or Uint32Array/);
        assert.throws(() => new Seed(null as unknown as bigint), /number, bigint or Uint32Array/);
    });

    it("equals 按 96 bit 熵比较", () => {
        assert.strictEqual(new Seed(7).equals(new Seed(7)), true);
        assert.strictEqual(new Seed(7).equals(new Seed(8)), false);
        // 截断成同一个 96 bit 值 => 相等
        assert.strictEqual(new Seed((1n << 96n) | 9n).equals(new Seed(9)), true);
        // 只差 w2 的高 16 bit => 不相等
        assert.strictEqual(
            new Seed(new Uint32Array([1, 2, 0x10000])).equals(new Seed(new Uint32Array([1, 2, 0]))),
            false,
        );
    });
});

// ---------------------------------------------------------------------------
// 2. 编码与检视
// ---------------------------------------------------------------------------

describe("Seed · 编码与检视", () => {
    it("toString 输出十进制全精度", () => {
        assert.strictEqual(new Seed(12345).toString(), "12345");
        assert.strictEqual(new Seed(2n ** 70n + 3n).toString(), (2n ** 70n + 3n).toString());
    });

    it("toWords 返回 3 × uint32 (与 toBigInt 一致) ", () => {
        const small = new Seed(0x12345);
        assert.deepEqual(Array.from(small.toWords()), [0x12345, 0, 0]);

        const full = new Seed(new Uint32Array([0xDEADBEEF, 0xCAFEBABE, 0x01234567]));
        assert.deepEqual(Array.from(full.toWords()), [0xDEADBEEF, 0xCAFEBABE, 0x01234567]);
        assert.strictEqual(
            full.toBigInt(),
            0xDEADBEEFn | (0xCAFEBABEn << 32n) | (0x01234567n << 64n),
        );
    });

    it("toWords 返回副本, 外部修改不影响种子", () => {
        const seed = new Seed(42);
        const words = seed.toWords();
        words[0] = 0xFFFFFFFF;
        words[2] = 0xFFFFFFFF;
        assert.strictEqual(seed.toBigInt(), 42n);
    });

    it("number 种子的高位字参与混合 (32 bit 以上不丢信息) ", () => {
        // 2^32 + 1 与 1 只在高 32 bit 上不同, 展开结果必须不同
        const a = new Seed(1).expand(4, 0);
        const b = new Seed(2 ** 32 + 1).expand(4, 0);
        assert.notEqual(a[0], b[0]);
        assert.notEqual(a[1], b[1]);
    });

    it("w2 的高 16 bit 参与 expand 混合", () => {
        const a = new Seed(new Uint32Array([7, 11, 0])).expand(4, 0);
        const b = new Seed(new Uint32Array([7, 11, 0xABCD0000])).expand(4, 0);
        assert.notDeepEqual(Array.from(a), Array.from(b));
    });
});

// ---------------------------------------------------------------------------
// 3. 确定性与非退化
// ---------------------------------------------------------------------------

describe("Seed · expand 的确定性与非退化", () => {
    it("同一 (种子, stream) 的展开完全确定", () => {
        const a = Array.from(new Seed(20241001).expand(8, 0));
        const b = Array.from(new Seed(20241001).expand(8, 0));
        assert.deepEqual(a, b);
    });

    it("展开结果与调用顺序无关 (无内部状态) ", () => {
        const seed = new Seed(20241001);
        const first = Array.from(seed.expand(8, 0));
        seed.expand(8, 7); // 中间穿插别的 stream, 不应影响后续调用
        assert.deepEqual(Array.from(seed.expand(8, 0)), first);
    });

    it("退化种子 (0 与 1) 展开后没有全零字", () => {
        for (const value of [0, 1]) {
            const words = new Seed(value).expand(4, 0);
            assert.ok(Array.from(words).every(w => w !== 0), `种子 ${value} 展开出全零字`);
        }
    });
});

// ---------------------------------------------------------------------------
// 4. 不同种子互不相关
// ---------------------------------------------------------------------------

describe("Seed · 不同种子的统计独立性", () => {
    const pairs: ReadonlyArray<{ label: string; a: Seed; b: Seed }> = [
        {label: "1 vs 2", a: new Seed(1), b: new Seed(2)},
        {label: "2 vs 3", a: new Seed(2), b: new Seed(3)},
        {label: "0 vs 1", a: new Seed(0), b: new Seed(1)},
        {label: "1000000 vs 1000001", a: new Seed(1000000), b: new Seed(1000001)},
        {label: "2^40 vs 2^40+1", a: new Seed(2n ** 40n), b: new Seed(2n ** 40n + 1n)},
        {label: "1 vs 2^39", a: new Seed(1), b: new Seed(2 ** 39)},
    ];

    for (const {label, a, b} of pairs) {
        it(`种子 ${label} 的展开统计无关`, () => {
            assertUnrelated(`种子 ${label}`, compare(a, 0, b, 0), UNRELATED_16_MIN, UNRELATED_16_MAX);
        });
    }
});

// ---------------------------------------------------------------------------
// 5. 不同 stream 互不相关
// ---------------------------------------------------------------------------

describe("Seed · 不同 stream 的统计独立性", () => {
    const pairs: ReadonlyArray<readonly [number, number]> = [[0, 1], [1, 2], [0, 2], [0, 100], [7, 8]];
    const seed = new Seed(1);

    for (const [u, v] of pairs) {
        it(`stream ${u} vs ${v} 的展开统计无关`, () => {
            assertUnrelated(`stream ${u} vs ${v}`, compare(seed, u, seed, v), UNRELATED_16_MIN, UNRELATED_16_MAX);
        });
    }
});

// ---------------------------------------------------------------------------
// 6. 雪崩
// ---------------------------------------------------------------------------

describe("Seed · 雪崩效应", () => {
    it("相邻数字种子之间也不相关", () => {
        const base = new Seed(1000).expand(4, 0);
        let minDiff = Infinity;
        for (let k = 1; k <= 32; k++) {
            minDiff = Math.min(minDiff, diffWords(base, new Seed(1000 + k).expand(4, 0)).diff);
        }
        assert.ok(minDiff > UNRELATED_4_MIN, `相邻种子最小汉明距离 ${minDiff}/128, 期望 > ${UNRELATED_4_MIN}`);
    });

    it("单 bit 扰动平均影响约 50% 输出位", () => {
        const base = new Seed(0x1234).expand(4, 0);
        let total = 0;
        for (let bit = 0; bit < 16; bit++) {
            total += diffWords(base, new Seed(0x1234 ^ (1 << bit)).expand(4, 0)).diff;
        }
        const average = total / 16;
        assert.ok(average > 50 && average < 78, `平均汉明距离 ${average.toFixed(1)}/128, 期望落在 (50, 78)`);
    });

    it("最高字 w2 (bit 64–95) 参与扩散", () => {
        const base = new Seed(0).expand(4, 0);
        let minDiff = Infinity;
        for (let bit = 64; bit < 96; bit++) {
            const seed = new Seed(1n << BigInt(bit)).expand(4, 0);
            minDiff = Math.min(minDiff, diffWords(base, seed).diff);
        }
        assert.ok(minDiff > UNRELATED_4_MIN, `w2 扰动最小汉明距离 ${minDiff}/128, 期望 > ${UNRELATED_4_MIN}`);
    });
});

// ---------------------------------------------------------------------------
// 7. 熵不塌缩
// ---------------------------------------------------------------------------

describe("Seed · 熵不塌缩", () => {
    it("20 万个连续种子展开后无状态碰撞", () => {
        const count = 200_000;
        const seen = new Set<string>();
        for (let i = 0; i < count; i++) {
            const words = new Seed(i).expand(4, 0);
            seen.add(`${words[0]},${words[1]},${words[2]},${words[3]}`);
        }
        assert.strictEqual(seen.size, count, `不同种子产生了相同的展开结果 (unique=${seen.size}/${count}) `);
    });
});

// ---------------------------------------------------------------------------
// 8. generate()
// ---------------------------------------------------------------------------

describe("Seed · generate()", () => {
    // 注意：这是全文件唯一依赖 crypto 熵源的部分, 理论上存在极小概率的碰撞. 
    it("两次 generate 都非零且互不相同", () => {
        const a = Seed.generate();
        const b = Seed.generate();
        assert.notEqual(a.toBigInt(), 0n);
        assert.strictEqual(a.equals(b), false, `两次 generate 得到相同种子: ${a}`);
    });

    it("generate 落在 96 bit 值域内", () => {
        const value = Seed.generate().toBigInt();
        assert.ok(value >= 0n && value < (1n << 96n), `越出 80 bit: ${value}`);
    });

    it("generate 使用满 96 bit（w2 高 16 bit 不再恒为 0）", () => {
        // 单次 w2 >= 2^16 的概率是 65535/65536; 20 次全落空的概率是 2^-320
        let sawHigh = false;
        for (let i = 0; i < 20; i++) {
            if (Seed.generate().toWords()[2] >= 0x10000) {
                sawHigh = true;
                break;
            }
        }
        assert.ok(sawHigh, "连续 20 次 generate 的 w2 都小于 2^16");
    });
});

// ---------------------------------------------------------------------------
// 9. expand 参数校验
// ---------------------------------------------------------------------------

describe("Seed · expand 参数校验", () => {
    it("expand(0) 返回空数组", () => {
        assert.strictEqual(new Seed(5).expand(0).length, 0);
    });

    it("负数 / 小数 / 非数字的 count 报错", () => {
        assert.throws(() => new Seed(5).expand(-1), /non-negative integer/);
        assert.throws(() => new Seed(5).expand(1.5), /non-negative integer/);
        assert.throws(() => new Seed(5).expand(NaN), /non-negative integer/);
    });

    it("stream 缺省为 0", () => {
        assert.deepEqual(Array.from(new Seed(5).expand(4)), Array.from(new Seed(5).expand(4, 0)));
    });
});

// ---------------------------------------------------------------------------
// 10. fromString
// ---------------------------------------------------------------------------

describe("Seed · fromString", () => {
    it("返回 Seed 实例，熵为 3 个 uint32 字", () => {
        const seed = Seed.fromString("hello");
        const w = seed.toWords();
        assert.equal(w.length, 3);
        for (const x of w) {
            assert.ok(Number.isInteger(x) && x >= 0 && x <= 0xffffffff, `word 越界: ${x}`);
        }
    });

    it("toString 是无符号十进制且可由 toBigInt 还原", () => {
        const s = Seed.fromString("hello");
        assert.equal(s.toString(), s.toBigInt().toString(10));
        assert.ok(BigInt(s.toString()) >= 0n);
    });

    it("空字符串合法且稳定", () => {
        const a = Seed.fromString("");
        const b = Seed.fromString("");
        expect(a.toWords()).toStrictEqual(b.toWords());
        // 空串应等价于无字节且长度=0的确定结果
        assert.equal(a.toString(), b.toString());
    });

    it("单字符不抛错", () => {
        assert.doesNotThrow(() => Seed.fromString("A"));
        assert.equal(Seed.fromString("A").toWords().length, 3);
    });

    it("超长字符串正常工作", () => {
        const long = "x".repeat(100_000);
        const s = Seed.fromString(long);
        assert.equal(s.toWords().length, 3);
    });
});

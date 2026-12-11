import type {NbtElement} from "../src/nbt/element/NbtElement.ts";
import {NbtAccounter} from "../src/nbt/NbtAccounter.ts";
import {NbtCompound} from "../src/nbt/element/NbtCompound.ts";
import {NbtInt8} from "../src/nbt/element/NbtInt8.ts";
import {NbtInt16} from "../src/nbt/element/NbtInt16.ts";
import {NbtInt32} from "../src/nbt/element/NbtInt32.ts";
import {NbtUint32} from "../src/nbt/element/NbtUint32.ts";
import {NbtFloat} from "../src/nbt/element/NbtFloat.ts";
import {NbtDouble} from "../src/nbt/element/NbtDouble.ts";
import {NbtString} from "../src/nbt/element/NbtString.ts";
import {NbtInt8Array} from "../src/nbt/element/NbtInt8Array.ts";
import {NbtUint8Array} from "../src/nbt/element/NbtUint8Array.ts";
import {NbtInt16Array} from "../src/nbt/element/NbtInt16Array.ts";
import {NbtInt32Array} from "../src/nbt/element/NbtInt32Array.ts";
import {NbtUint32Array} from "../src/nbt/element/NbtUint32Array.ts";
import {NbtFloatArray} from "../src/nbt/element/NbtFloatArray.ts";
import {NbtDoubleArray} from "../src/nbt/element/NbtDoubleArray.ts";
import {NbtStringArray} from "../src/nbt/element/NbtStringArray.ts";
import {NbtCompoundArray} from "../src/nbt/element/NbtCompoundArray.ts";
import {NbtSerialization} from "../src/nbt/NbtSerialization.ts";
import {NbtUnserialization} from "../src/nbt/NbtUnserialization.ts";
import {NbtTypes} from "../src/nbt/NbtTypes.ts";

import {assert, describe, it} from "vitest";
import {SNbtUnserialization} from "../src/nbt/SNbtUnserialization.ts";

NbtTypes.init();

const i32 = (v: number) => NbtInt32.of(v);
const wrap = (element: NbtElement) => new NbtCompound().set("k", element);

function assertRoundTrip(nbt: NbtCompound, label: string) {
    NbtTypes.init();

    for (const pretty of [false, true]) {
        const snbt = NbtSerialization.toSNbt(nbt, pretty);
        let back: NbtCompound;
        try {
            back = SNbtUnserialization.fromSNbt(snbt);
        } catch (e) {
            console.error(e);
            throw new Error(`${label} (pretty=${pretty}) 无法回读: ${(e as Error).message}\nSNBT: ${snbt}`);
        }

        const original = NbtSerialization.toRootBinary(nbt);
        const reparsed = NbtSerialization.toRootBinary(back);
        assert.deepEqual([...original], [...reparsed], `${label} (pretty=${pretty}) 二进制不一致\nSNBT: ${snbt}`);
        assert.strictEqual(
            NbtSerialization.toSNbt(back, pretty),
            snbt,
            `${label} (pretty=${pretty}) 二次序列化不稳定`
        );
    }
}

describe("SNBT 往返 · 标量与字符串", () => {
    it("所有标量类型", () => {
        assertRoundTrip(wrap(NbtInt8.of(-128)), "i8");
        assertRoundTrip(wrap(NbtInt16.of(-32768)), "i16");
        assertRoundTrip(wrap(i32(-2147483648)), "i32");
        assertRoundTrip(wrap(NbtUint32.of(4294967295)), "u32");
        assertRoundTrip(wrap(NbtFloat.of(-1.5)), "float");
        assertRoundTrip(wrap(NbtDouble.of(1.25e300)), "double");
    });

    it("字符串转义与空串 / 非 BMP", () => {
        assertRoundTrip(wrap(NbtString.of('q" b\\ s\n t')), "string");
        assertRoundTrip(wrap(NbtString.of("")), "string-empty");
        assertRoundTrip(wrap(NbtString.of("中文🙂")), "string-unicode");
    });

    it("NaN / Infinity", () => {
        NbtTypes.init();

        const cases: [string, NbtElement, (back: NbtCompound) => boolean][] = [
            ["nan-float", NbtFloat.of(NaN), b => Number.isNaN(b.getFloat("k"))],
            ["inf-float", NbtFloat.of(Infinity), b => b.getFloat("k") === Infinity],
            ["nan-double", NbtDouble.of(NaN), b => Number.isNaN(b.getDouble("k"))],
            ["ninf-double", NbtDouble.of(-Infinity), b => b.getDouble("k") === -Infinity],
        ];

        for (const [label, element, check] of cases) {
            const nbt = wrap(element);
            const snbt = NbtSerialization.toSNbt(nbt, false);
            const back = SNbtUnserialization.fromSNbt(snbt);
            assert.ok(check(back), `${label}: ${snbt}`);
            assert.strictEqual(NbtSerialization.toSNbt(back, false), snbt);
        }
    });
});

describe("SNBT 往返 · 数组", () => {
    it("数值数组保留类型与负值", () => {
        assertRoundTrip(wrap(new NbtInt8Array(new Int8Array([-128, 0, 127]))), "i8a");
        assertRoundTrip(wrap(new NbtUint8Array(new Uint8Array([0, 255]))), "u8a");
        assertRoundTrip(wrap(new NbtInt16Array(new Int16Array([-32768, 32767]))), "i16a");
        assertRoundTrip(wrap(new NbtInt32Array(new Int32Array([-1, 2147483647]))), "i32a");
        assertRoundTrip(wrap(new NbtUint32Array(new Uint32Array([0, 4294967295]))), "u32a");
        assertRoundTrip(wrap(new NbtFloatArray(new Float32Array([-1.5, 2.5]))), "fa");
        assertRoundTrip(wrap(new NbtDoubleArray(new Float64Array([-1.5, 2.5]))), "da");
    });

    it("数值数组中的 NaN / Infinity", () => {
        assertRoundTrip(wrap(new NbtFloatArray(new Float32Array([NaN, Infinity, -Infinity, 1.5]))), "fa-special");
        assertRoundTrip(wrap(new NbtDoubleArray(new Float64Array([NaN, Infinity, -Infinity, 1.5]))), "da-special");
    });

    it("空数值数组 [x;]", () => {
        assertRoundTrip(wrap(new NbtInt8Array(new Int8Array(0))), "i8a-empty");
        assertRoundTrip(wrap(new NbtUint8Array(new Uint8Array(0))), "u8a-empty");
        assertRoundTrip(wrap(new NbtInt16Array(new Int16Array(0))), "i16a-empty");
        assertRoundTrip(wrap(new NbtInt32Array(new Int32Array(0))), "i32a-empty");
        assertRoundTrip(wrap(new NbtUint32Array(new Uint32Array(0))), "u32a-empty");
        assertRoundTrip(wrap(new NbtFloatArray(new Float32Array(0))), "fa-empty");
        assertRoundTrip(wrap(new NbtDoubleArray(new Float64Array(0))), "da-empty");
    });

    it("非空字符串 / compound 数组", () => {
        assertRoundTrip(wrap(new NbtStringArray(["A", "", 'q"', "b\\"])), "sa");
        assertRoundTrip(wrap(new NbtCompoundArray([
            new NbtCompound().set("x", i32(-1)),
            new NbtCompound(),
        ])), "ca");
    });

    it("旧格式 [] 仍按 Int32Array 解析", () => {
        NbtTypes.init();
        const back = SNbtUnserialization.fromSNbt('{"k":[]}');
        assert.ok(back.getInt32Array("k") !== null);
        assert.strictEqual(back.getInt32Array("k")!.length, 0);
    });
});

describe("SNBT 往返 · 键与整树", () => {
    it("键名转义", () => {
        assertRoundTrip(new NbtCompound()
            .set('key"quote', i32(1))
            .set("key\\back", i32(2))
            .set("", i32(3))
            .set("中文键", i32(4))
            .set("line\nbreak", i32(5)), "weird-keys");
    });

    it("整棵树二进制一致", () => {
        const big = new NbtCompound()
            .set("i8", NbtInt8.of(-5))
            .set("i16", NbtInt16.of(-300))
            .set("i32", i32(-123456))
            .set("u32", NbtUint32.of(4000000000))
            .set("f", NbtFloat.of(1.5))
            .set("d", NbtDouble.of(2.25))
            .set("s", NbtString.of("hello"))
            .set("i8a", new NbtInt8Array(new Int8Array([-1, 2])))
            .set("u8a", new NbtUint8Array(new Uint8Array([255, 0])))
            .set("i16a", new NbtInt16Array(new Int16Array([1, 2, 3])))
            .set("i32a", new NbtInt32Array(new Int32Array([1, -2, 3])))
            .set("u32a", new NbtUint32Array(new Uint32Array([1, 2])))
            .set("fa", new NbtFloatArray(new Float32Array([1.5, 2.5])))
            .set("da", new NbtDoubleArray(new Float64Array([1.5, 2.5])))
            .set("sa", new NbtStringArray(["A", "", "BC"]))
            .set("ca", new NbtCompoundArray([new NbtCompound().set("k", i32(1))]))
            .set("nested", new NbtCompound()
                .set("x", i32(1))
                .set("y", new NbtStringArray(["A", "BB"])));

        assertRoundTrip(big, "big");
    });

    it("往返后 usage 与 compact 读取一致", () => {
        NbtTypes.init();
        const nbt = new NbtCompound()
            .set("sa", new NbtStringArray(["A", "", "BC"]))
            .set("ca", new NbtCompoundArray([new NbtCompound().set("k", i32(1))]))
            .set("nested", new NbtCompound().set("x", i32(1)));

        const snbtAcc = NbtAccounter.of(1 << 20);
        SNbtUnserialization.fromSNbt(NbtSerialization.toSNbt(nbt, false), snbtAcc);

        const compactAcc = NbtAccounter.of(1 << 20);
        NbtUnserialization.fromRootCompactBinary(NbtSerialization.toRootCompactBinary(nbt), compactAcc);

        assert.strictEqual(snbtAcc.getUsage(), compactAcc.getUsage());
    });
});

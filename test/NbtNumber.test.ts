import {NbtInt8} from "../src/nbt/element/NbtInt8.ts";
import {NbtInt16} from "../src/nbt/element/NbtInt16.ts";
import {NbtInt32} from "../src/nbt/element/NbtInt32.ts";
import {NbtUint32} from "../src/nbt/element/NbtUint32.ts";

import {assert, describe, it} from "vitest";
import {MAX_I16, MAX_I8, MAX_U32, MIN_I32, MIN_I8} from "../src/utils/math/numeric.ts";

describe("Nbt 数值元素 · 饱和语义", () => {
    it("NbtInt8.of 负小数向零截断, 并命中缓存", () => {
        assert.strictEqual(NbtInt8.of(-1.9).value, -1);
        assert.strictEqual(NbtInt8.of(-1.9).toSNBT(), "-1b");
        // 缓存按值索引, 截断后必须与整数版本是同一个实例
        assert.strictEqual(NbtInt8.of(-1.9), NbtInt8.of(-1));
        assert.strictEqual(NbtInt8.of(-0.9).value, 0);
        assert.strictEqual(NbtInt8.of(-0.9), NbtInt8.of(0));
    });

    it("NbtInt8.of 越界夹紧,缓存下标不会越界", () => {
        assert.strictEqual(NbtInt8.of(1000).value, MAX_I8);
        assert.strictEqual(NbtInt8.of(-1000).value, MIN_I8);
        assert.strictEqual(NbtInt8.of(Infinity).value, MAX_I8);
        assert.strictEqual(NbtInt8.of(-Infinity).value, MIN_I8);
        // 每个结果都必须是缓存里的真实实例, 而不是 undefined.
        for (const v of [-1e9, -128.5, 0, 127.5, 1e9, NaN]) {
            assert.ok(NbtInt8.of(v) instanceof NbtInt8, `NbtInt8.of(${v}) 未命中缓存`);
        }
    });

    it("NbtInt16 / NbtInt32 负小数向零截断", () => {
        assert.strictEqual(NbtInt16.of(-1.9).value, -1);
        assert.strictEqual(NbtInt16.of(32767.9).value, MAX_I16);
        assert.strictEqual(NbtInt32.of(-1.9).value, -1);
        assert.strictEqual(NbtInt32.of(MIN_I32 - 1).value, MIN_I32);
        assert.ok(!Object.is(NbtInt32.of(-0.4).value, -0), "NbtInt32.of(-0.4) 不应留下 -0");
    });

    it("NbtUint32 夹紧到 [0, 2^32-1]", () => {
        assert.strictEqual(NbtUint32.of(-0.5).value, 0);
        assert.strictEqual(NbtUint32.of(-1).value, 0);
        assert.strictEqual(NbtUint32.of(MAX_U32).value, MAX_U32);
        assert.strictEqual(NbtUint32.of(MAX_U32 + 5).value, MAX_U32);
        assert.strictEqual(NbtUint32.of(2 ** 32).value, MAX_U32);
        assert.ok(!Object.is(NbtUint32.of(-0.5).value, -0), "NbtUint32.of(-0.5) 不应留下 -0");
    });
});

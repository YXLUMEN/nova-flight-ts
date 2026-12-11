import {NbtAccounter} from "../src/nbt/NbtAccounter.ts";
import {BinaryReader} from "../src/serialization/BinaryReader.ts";
import {BinaryWriter} from "../src/serialization/BinaryWriter.ts";
import {NbtInt32Array} from "../src/nbt/element/NbtInt32Array.ts";
import {NbtStringArray} from "../src/nbt/element/NbtStringArray.ts";
import {NbtSerialization} from "../src/nbt/NbtSerialization.ts";
import {NbtUnserialization} from "../src/nbt/NbtUnserialization.ts";
import {NbtTypes} from "../src/nbt/NbtTypes.ts";
import {IllegalArgumentError, NbtSizeValidationException} from "../src/type/errors.ts";

import {assert, describe, it} from "vitest";
import {SNbtUnserialization} from "../src/nbt/SNbtUnserialization.ts";

describe("NbtAccounter 记账必须先于分配", () => {
    it("正常读取时按 模型 记账", () => {
        const writer = new BinaryWriter(24);
        writer.writeVarUint(3);
        writer.writeInt32(1);
        writer.writeInt32(-2);
        writer.writeInt32(3);

        const bytes = writer.toUint8Array();
        const acc = NbtAccounter.of(1 << 20);
        const array = NbtInt32Array.TYPE.read(new BinaryReader(bytes), acc);

        assert.deepEqual([...array.elements], [1, -2, 3]);
        // 64 (array header) + 4 * 3
        assert.strictEqual(acc.getUsage(), 64 + Int32Array.BYTES_PER_ELEMENT * 3);
    });

    it("数据合法但超过 quota 时同样在分配前拒绝", () => {
        const writer = new BinaryWriter();
        writer.writeVarUint(1000);
        writer.pushBytes(new Uint8Array(4000))

        const payload = writer.toUint8Array();
        const acc = NbtAccounter.of(100);

        assert.throws(() => NbtInt32Array.TYPE.read(new BinaryReader(payload), acc), NbtSizeValidationException);
    });

    it("StringArray 逐元素记账", () => {
        const writer = new BinaryWriter(32);
        writer.writeVarUint(2);
        writer.writeString('A');
        writer.writeString('');

        const bytes = writer.toUint8Array();
        const acc = NbtAccounter.of(1 << 20);
        const array = NbtStringArray.TYPE.read(new BinaryReader(bytes), acc);

        assert.deepEqual(array.elements, ["A", ""]);
        // 64 (header) + 2 * 32 (slots) + (16 + 2) + 16
        assert.strictEqual(
            acc.getUsage(),
            64
            + 32 * 2
            + (16 + 2)
            + 16
        );
    });
});

describe("NbtAccounter · 配额与深度", () => {
    it("拒绝 NaN 与负数, 避免配额被永久污染", () => {
        const acc = NbtAccounter.of(100);

        assert.throws(() => acc.account(NaN), IllegalArgumentError);
        assert.throws(() => acc.account(-1), IllegalArgumentError);
        assert.strictEqual(acc.getUsage(), 0);
    });

    it("深度只由 pushStack 限制, 与 quota 无关", () => {
        const acc = NbtAccounter.maxQuota();

        for (let i = 0; i < 512; i++) acc.pushStack();
        assert.throws(() => acc.pushStack(), NbtSizeValidationException);

        for (let i = 0; i < 512; i++) acc.popStack();
        assert.strictEqual(acc.getDepth(), 0);
    });
});

describe("NbtAccounter · 同一棵树各编码 usage 一致", () => {
    const readAll = (snbt: string) => {
        NbtTypes.init();
        const tree = SNbtUnserialization.fromSNbt(snbt);
        const binary = NbtSerialization.toRootBinary(tree);
        const compact = NbtSerialization.toRootCompactBinary(tree);

        const usage = (read: (acc: NbtAccounter) => unknown) => {
            const acc = NbtAccounter.of(1 << 20);
            read(acc);
            return acc.getUsage();
        };

        return {
            snbtUsage: usage(acc => SNbtUnserialization.fromSNbt(snbt, acc)),
            binaryUsage: usage(acc => NbtUnserialization.fromRootBinary(binary, acc)),
            compactUsage: usage(acc => NbtUnserialization.fromRootCompactBinary(compact, acc)),
        };
    };

    it("小树的精确期望值", () => {
        const {snbtUsage, binaryUsage, compactUsage} = readAll(
            '{"a":7i,"s":"xy","arr":[i;1,2,3],"sub":{"b":1b}}'
        );

        // 64
        // + "a" (48+2) + Int32 36
        // + "s" (48+2) + String (48+4)
        // + "arr" (48+6) + Int32Array (64+12)
        // + "sub" (48+6) + Compound (64 + "b" 50 + Int8 33)
        const expected = 64
            + (48 + 2) + 36
            + (48 + 2) + (48 + 4)
            + (48 + 6) + (64 + 12)
            + (48 + 6) + (64 + (48 + 2) + 33);

        assert.strictEqual(expected, 583);
        assert.strictEqual(binaryUsage, expected);
        assert.strictEqual(compactUsage, expected);
        assert.strictEqual(snbtUsage, expected);
    });

    it("StringArray 与 CompoundArray 各路径一致", () => {
        const strings = readAll('{"ss":["A","","BC"]}');
        // 64 + "ss" 52 + StringArray(64 + (48+2) + (48+0) + (48+4))
        assert.strictEqual(strings.snbtUsage, 64 + 52 + (64 + 50 + 48 + 52));
        assert.strictEqual(strings.binaryUsage, strings.snbtUsage);
        assert.strictEqual(strings.compactUsage, strings.snbtUsage);

        const compounds = readAll('{"list":[{"x":1i},{"x":2i}]}');
        // 64 + "list" 56 + CompoundArray(64 + 2*32 + 2*(64 + 50 + 36))
        assert.strictEqual(compounds.snbtUsage, 64 + 56 + (64 + 64 + 2 * (64 + 50 + 36)));
        assert.strictEqual(compounds.binaryUsage, compounds.snbtUsage);
        assert.strictEqual(compounds.compactUsage, compounds.snbtUsage);
    });

    it("混合标量 / 数组 / 嵌套 compound 全路径一致", () => {
        const snbt = '{'
            + '"i8":-5b,"i16":300s,"i32":123456i,"u32":4000000000u,"f":1.5f,"d":2.25d,'
            + '"str":"hello","emptyStr":"",'
            + '"nested":{"x":1i,"y":["A","BB"]},'
            + '"i8a":[b;1,-2],"u8a":[B;255,0],"i16a":[S;1,2,3],"i32a":[i;1,2,3],'
            + '"u32a":[I;1,2],"fa":[F;1.5,2.5],"da":[D;1.5,2.5],'
            + '"sa":["A","","BC"],"ca":[{"k":1i},{"k":2i,"z":3b}]'
            + '}';

        const {snbtUsage, binaryUsage, compactUsage} = readAll(snbt);

        assert.strictEqual(binaryUsage, snbtUsage);
        assert.strictEqual(compactUsage, snbtUsage);
    });
});

describe("NbtAccounter · SNBT 嵌套记账", () => {
    it("嵌套 compound 计入父 accounter", () => {
        // 根 64 + "a" 50 = 114; 嵌套还需要 64 + 50 + 36, 总 264
        assert.throws(
            () => SNbtUnserialization.fromSNbt('{"a":{"b":1i}}', NbtAccounter.of(200)),
            NbtSizeValidationException
        );
    });

    it("大量兄弟 compound 不会泄漏深度", () => {
        const fields = Array.from({length: 600}, (_, i) => `"k${i}":{}`).join(',');
        const acc = NbtAccounter.defaultQuota();

        const nbt = SNbtUnserialization.fromSNbt(`{${fields}}`, acc);

        assert.strictEqual(nbt.size(), 600);
        assert.strictEqual(acc.getDepth(), 0);
    });

    it("嵌套过深时拒绝", () => {
        const depth = 520;
        const snbt = '{"a":'.repeat(depth) + '{}' + '}'.repeat(depth);

        assert.throws(
            () => SNbtUnserialization.fromSNbt(snbt),
            NbtSizeValidationException
        );
    });
});

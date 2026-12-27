import {describe, expect, it, vi} from "vitest";
import {GroupBuilder} from "../src/serialization/codec/GroupBuilder.ts";
import {FieldCodec} from "../src/serialization/codec/FieldCodec.ts";
import {CodecImpl} from "../src/serialization/codec/CodecImpl.ts";
import {DataResult} from "../src/serialization/DataResult.ts";
import {NbtString} from "../src/nbt/element/NbtString.ts";
import {NbtInt32} from "../src/nbt/element/NbtInt32.ts";

vi.mock("../src/utils/Log.ts", () => ({
    Log: {info: vi.fn(), warn: vi.fn(), error: vi.fn(), message: vi.fn()},
}));

interface Foo {
    id: string;
    n: number;
}

describe("GroupBuilder 链式构造", () => {
    const stringCodec = new CodecImpl<string>(
        value => DataResult.ok(NbtString.of(value)),
        input => input instanceof NbtString ? DataResult.ok(input.value) : DataResult.err('Expected string'),
        'string'
    );

    const intCodec = new CodecImpl<number>(
        value => DataResult.ok(NbtInt32.of(value)),
        input => input instanceof NbtInt32 ? DataResult.ok(input.value) : DataResult.err('Expected int'),
        'int'
    );

    const shorthandCodec = new GroupBuilder<Foo, []>()
        .field(new FieldCodec('id', stringCodec).for(val => val.id))
        .field(new FieldCodec('n', intCodec).for(val => val.n))
        .apply((id, n) => ({id, n}));

    const boundFieldCodec = new GroupBuilder<Foo, []>()
        .field(new FieldCodec('id', stringCodec).for(v => v.id))
        .field(new FieldCodec('n', intCodec).for(v => v.n))
        .apply((id, n) => ({id, n}));

    it.each([shorthandCodec, boundFieldCodec])("按字段顺序包装/还原 record", CODEC => {
        const value: Foo = {id: "abc", n: 42};
        const encoded = CODEC.encodeStart(value);
        expect(encoded.isOk()).toBe(true);
        const decoded = CODEC.decode(encoded.unwrap());
        expect(decoded.isOk()).toBe(true);
        expect(decoded.unwrap()).toEqual(value);
    });
});
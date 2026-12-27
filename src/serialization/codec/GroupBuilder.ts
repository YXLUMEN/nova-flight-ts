import type {Codec} from "../Codec.ts";
import type {BoundField} from "./BoundField.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import type {MapDecoder, MapEncoder} from "../MapCodec.ts";
import {CodecImpl} from "./CodecImpl.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {DataResult} from "../DataResult.ts";
import {RecordBuilder} from "../RecordBuilder.ts";
import {NbtEnd} from "../../nbt/element/NbtEnd.ts";
import {ErrorArray} from "../ErrorArray.ts";

/**
 * 结构体 codec 构建器: Codecs.group<C>() 逐个 field 收集 BoundField 后,
 * apply(构造函数) 按字段顺序组合成 Codec<C>.
 * decode 依次解码字段, 第一个失败的字段短路并携带其错误信息.
 */
export class GroupBuilder<C, V extends readonly unknown[]> {
    private readonly fields: BoundField<C, any>[] = [];

    public field<A>(field: BoundField<C, A>): GroupBuilder<C, readonly [...V, A]> {
        this.fields.push(field);
        return this as any;
    }

    public encoder(): MapEncoder<C> {
        const fields = this.fields;
        return (value, prefix) => {
            for (const field of fields) field.encode(value, prefix);
            return prefix;
        };
    }

    public decoder(to: (...values: V) => C): MapDecoder<C> {
        const fields = this.fields;
        return (input) => {
            const values: unknown[] = [];
            const fail = new ErrorArray<unknown>();

            for (let i = 0; i < fields.length; i++) {
                const result = fields[i].decode(input);
                const value = result.resultOrPartial();

                // missing field is fatal error
                if (value.isEmpty()) return result as DataResult<C>;

                values.push(value.get());
                fail.push(result);
            }

            const record = to(...values as unknown as V);
            return fail.hasErrors()
                ? DataResult.err(() => `part of group failed: ${fail}`, record)
                : DataResult.ok(record);
        };
    }

    public apply(to: (...values: V) => C, name?: string): Codec<C> {
        Object.freeze(this.fields);

        const fields = this.fields;
        const encoder = this.encoder();
        const decoder = this.decoder(to);

        return new CodecImpl(
            (value: C): DataResult<NbtElement> => encoder(value, new RecordBuilder()).build(NbtEnd.INSTANCE),
            (input: NbtElement): DataResult<C> => input instanceof NbtCompound
                ? decoder(input)
                : DataResult.err(() => `Expected NbtCompound, got "${input}"`)
            ,
            name ?? `[GroupCodec] (${fields.length} fields)`
        );
    }
}

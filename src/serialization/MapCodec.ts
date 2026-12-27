import type {NbtCompound} from "../nbt/element/NbtCompound.ts";
import type {DataResult} from "./DataResult.ts";
import type {Return} from "../type/types.ts";
import {BoundField} from "./codec/BoundField.ts";
import type {RecordBuilder} from "./RecordBuilder.ts";

export abstract class MapCodec<A> {
    public abstract encode(input: A, prefix: RecordBuilder): RecordBuilder;

    public abstract decode(input: NbtCompound): DataResult<A>;

    public for<C>(getter: Return<C, A>): BoundField<C, A> {
        return new BoundField(this, getter);
    }
}

export type MapEncoder<A> = (value: A, prefix: RecordBuilder) => RecordBuilder;

export type MapDecoder<A> = (input: NbtCompound) => DataResult<A>;
import type {Codec} from "../Codec.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import type {Return} from "../../type/types.ts";
import type {MapLike} from "../MapLike.ts";
import {funName} from "../../utils/util.ts";
import {DataResult} from "../DataResult.ts";
import {RecordBuilder} from "../RecordBuilder.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {MutNbtString} from "../../nbt/element/MutNbtString.ts";
import {NbtEnd} from "../../nbt/element/NbtEnd.ts";
import {ErrorArray} from "../ErrorArray.ts";

export class DispatchedMapCodec<K, V> implements Codec<Map<K, V>> {
    private readonly keyCodec: Codec<K>;
    private readonly codecGetter: Return<K, Codec<V>>;

    public constructor(keyCodec: Codec<K>, valueCodec: Return<K, Codec<V>>) {
        this.keyCodec = keyCodec;
        this.codecGetter = valueCodec;
    }

    public encode(input: MapLike<K, V>, prefix: NbtElement): DataResult<NbtElement> {
        const builder = new RecordBuilder();
        for (const [k, v] of input) {
            builder.add(this.keyCodec.encodeStart(k), this.codecGetter(k).encodeStart(v));
        }
        return builder.build(prefix);
    }

    public encodeStart(input: Map<K, V>): DataResult<NbtElement> {
        return this.encode(input, NbtEnd.INSTANCE);
    }

    public decode(input: NbtElement): DataResult<Map<K, V>> {
        if (!(input instanceof NbtCompound)) {
            return DataResult.err(() => `Expected NbtCompound, got "${input}"`);
        }

        const read = new Map<K, V>();
        const mutNbt = new MutNbtString('');
        const fail = new ErrorArray<[K, V]>();

        return input
            .iter()
            .reduce((prev, curr) => {
                mutNbt.value = curr[0];
                const key = this.keyCodec.decode(mutNbt);
                const value = key.map(this.codecGetter).flatMap(c => c.decode(curr[1]));

                // noinspection DuplicatedCode
                const combine = key.combine(value);
                const pair = combine.resultOrPartial();
                if (pair.isPresent()) {
                    const [k, v] = pair.get();
                    read.set(k, v);
                }
                fail.push(combine);
                return prev.and(combine);
            }, DataResult.ok<[K, V]>(null!))
            .map(() => read)
            .setPartial(read)
            .mapError(s => `${s} missed input: ${fail}`);
    }

    public toString(): string {
        return `[DispatchedMapCodec] ${this.keyCodec}:${funName(this.codecGetter)}`;
    }
}
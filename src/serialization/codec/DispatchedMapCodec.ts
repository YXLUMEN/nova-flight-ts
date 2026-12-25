import type {Codec} from "../Codec.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import type {Return} from "../../type/types.ts";
import type {MapLike} from "../MapLike.ts";
import {DataResult, ErrorResult} from "../DataResult.ts";
import {RecordBuilder} from "../RecordBuilder.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {MutNbtString} from "../../nbt/element/MutNbtString.ts";

export class DispatchedMapCodec<K, V> {
    private readonly keyCodec: Codec<K>;
    private readonly codecGetter: Return<K, Codec<V>>;

    public constructor(keyCodec: Codec<K>, valueCodec: Return<K, Codec<V>>) {
        this.keyCodec = keyCodec;
        this.codecGetter = valueCodec;
    }

    public encode(input: MapLike<K, V>, prefix: NbtElement): DataResult<NbtElement> {
        const builder = new RecordBuilder();
        for (const [k, v] of input) {
            builder.add(this.keyCodec.encode(k), this.codecGetter(k).encode(v));
        }
        return builder.build(prefix);
    }

    public decode(input: NbtElement): DataResult<Map<K, V>> {
        if (!(input instanceof NbtCompound)) {
            return DataResult.err(() => `Not a map: ${input}`);
        }

        const read = new Map<K, V>();
        const mutNbt = new MutNbtString('');
        let fail: ErrorResult<[K, V]>[] | null = null;

        const result = input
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
                if (combine.isErr()) {
                    fail ??= [];
                    fail.push(combine);
                }

                return prev.and(combine);
            }, DataResult.ok<[K, V]>(null!));

        return result
            .map(() => read)
            .setPartial(read)
            .mapError(s => `${s} missed input ${fail}`);
    }
}
import type {Codec} from "../Codec.ts";
import type {MapLike} from "../MapLike.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import {DataResult, ErrorResult} from "../DataResult.ts";
import {MutNbtString} from "../../nbt/element/MutNbtString.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {RecordBuilder} from "../RecordBuilder.ts";

export class MapRecordCodec<K, V> {
    private readonly keyCodec: Codec<K>;
    private readonly valueCodec: Codec<V>;

    public constructor(keyCodec: Codec<K>, valueCodec: Codec<V>) {
        this.keyCodec = keyCodec;
        this.valueCodec = valueCodec;
    }

    public encode(input: MapLike<K, V>, prefix: NbtElement): DataResult<NbtElement> {
        const builder = new RecordBuilder();
        for (const [k, v] of input) {
            builder.add(this.keyCodec.encode(k), this.valueCodec.encode(v));
        }
        return builder.build(prefix);
    }

    public decode(input: NbtElement): DataResult<Map<K, V>> {
        if (!(input instanceof NbtCompound)) {
            return DataResult.err(() => `MapRecord expected NbtCompound, got ${input}`);
        }

        const read = new Map<K, V>();
        const mutNbt = new MutNbtString('');
        let fail: ErrorResult<[K, V]>[] | null = null;

        const result = input
            .iter()
            .reduce((prev, curr) => {
                mutNbt.value = curr[0];
                const key = this.keyCodec.decode(mutNbt);
                const value = this.valueCodec.decode(curr[1]);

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
import type {Codec} from "../Codec.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {MapLike} from "../MapLike.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import {DataResult, ErrorResult} from "../DataResult.ts";
import {MutNbtString} from "../../nbt/element/MutNbtString.ts";
import {NbtString} from "../../nbt/element/NbtString.ts";

export class MapRecordCodec<K, V> {
    private static readonly NOT_STRING: DataResult<NbtCompound> = DataResult.err('not string type');

    private readonly keyCodec: Codec<K>;
    private readonly valueCodec: Codec<V>;

    public constructor(keyCodec: Codec<K>, valueCodec: Codec<V>) {
        this.keyCodec = keyCodec;
        this.valueCodec = valueCodec;
    }

    public encode(input: MapLike<K, V>, prefix: NbtCompound): DataResult<NbtCompound> {
        let tail: DataResult<NbtCompound> = DataResult.ok(null!);

        for (const [k, v] of input) {
            const key = this.keyCodec.encode(k);
            tail = key.flatMap(val => {
                return this.add(val, this.valueCodec.encode(v), prefix);
            });
        }

        return tail;
    }

    public decode(input: NbtCompound): DataResult<Map<K, V>> {
        const read = new Map<K, V>();
        const mutNbt = new MutNbtString('');
        let fail: ErrorResult<[K, V]>[] | null = null;

        const result = input
            .iter()
            .reduce((prev, curr) => {
                mutNbt.value = curr[0];
                const key = this.keyCodec.decode(mutNbt);
                const value = this.valueCodec.decode(curr[1]);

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

    private add(key: NbtElement, value: DataResult<NbtElement>, prefix: NbtCompound): DataResult<NbtCompound> {
        return key instanceof NbtString
            ? value.map(val => prefix.set(key.value, val))
            : MapRecordCodec.NOT_STRING;
    }
}
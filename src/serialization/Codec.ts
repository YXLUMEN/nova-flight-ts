import type {NbtElement} from "../nbt/element/NbtElement.ts";
import type {DataResult} from "./DataResult.ts";

export interface Codec<A> {
    encode(input: A, prefix: NbtElement): DataResult<NbtElement>;

    encodeStart(input: A): DataResult<NbtElement>;

    decode(input: NbtElement): DataResult<A>;
}

export type Encoder<A> = (input: A, prefix: NbtElement) => DataResult<NbtElement>;

export type Decoder<A> = (input: NbtElement) => DataResult<A>;
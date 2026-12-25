import type {NbtElement} from "../nbt/element/NbtElement.ts";
import type {DataResult} from "./DataResult.ts";

export interface Codec<A> {
    encode(input: A): DataResult<NbtElement>;

    decode(input: NbtElement): DataResult<A>;
}

export type Encoder<A> = (input: A) => DataResult<NbtElement>;

export type Decoder<A> = (input: NbtElement) => DataResult<A>;
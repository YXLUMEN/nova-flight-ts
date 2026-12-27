import type {Codec, Decoder, Encoder} from "../Codec.ts";
import type {DataResult} from "../DataResult.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import {NbtEnd} from "../../nbt/element/NbtEnd.ts";

export class CodecImpl<A> implements Codec<A> {
    private readonly encoder: Encoder<A>;
    private readonly decoder: Decoder<A>;
    private readonly name: string;

    public constructor(encoder: Encoder<A>, decoder: Decoder<A>, name: string) {
        this.encoder = encoder;
        this.decoder = decoder;
        this.name = name;
        Object.freeze(this);
    }

    public encode(input: A, prefix: NbtElement): DataResult<NbtElement> {
        return this.encoder(input, prefix);
    }

    public encodeStart(input: A): DataResult<NbtElement> {
        return this.encoder(input, NbtEnd.INSTANCE);
    }

    public decode(input: NbtElement): DataResult<A> {
        return this.decoder(input);
    }

    public toString(): string {
        return this.name;
    }
}
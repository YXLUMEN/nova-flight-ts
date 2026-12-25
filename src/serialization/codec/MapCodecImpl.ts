import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {DataResult} from "../DataResult.ts";
import {MapCodec, type MapDecoder, type MapEncoder} from "../MapCodec.ts";

export class MapCodecImpl<T> extends MapCodec<T> {
    public constructor(
        private readonly encoder: MapEncoder<T>,
        private readonly decoder: MapDecoder<T>,
    ) {
        super();
    }

    public encode(value: T, prefix: NbtCompound): DataResult<NbtCompound> {
        return this.encoder(value, prefix);
    }

    public decode(input: NbtCompound): DataResult<T> {
        return this.decoder(input);
    }
}
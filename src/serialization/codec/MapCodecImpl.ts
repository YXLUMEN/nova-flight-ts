import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {DataResult} from "../DataResult.ts";
import type {RecordBuilder} from "../RecordBuilder.ts";
import {MapCodec, type MapDecoder, type MapEncoder} from "../MapCodec.ts";
import {funName} from "../../utils/util.ts";

export class MapCodecImpl<T> extends MapCodec<T> {
    public constructor(
        private readonly encoder: MapEncoder<T>,
        private readonly decoder: MapDecoder<T>,
    ) {
        super();
    }

    public encode(input: T, prefix: RecordBuilder): RecordBuilder {
        return this.encoder(input, prefix);
    }

    public decode(input: NbtCompound): DataResult<T> {
        return this.decoder(input);
    }

    public override toString(): string {
        return `[MapCodec] ${funName(this.encoder)}:${funName(this.decoder)}`;
    }
}
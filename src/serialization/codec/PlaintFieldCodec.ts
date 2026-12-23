import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {DataResult} from "../DataResult.ts";
import type {BoundField} from "./BoundField.ts";
import {MapCodec, type MapDecoder, type MapEncoder} from "../MapCodec.ts";
import {GroupBuilder} from "./GroupBuilder.ts";

export class PlaintFieldCodec<A, F extends readonly BoundField<A, any>[]> extends MapCodec<A> {
    private readonly encoder: MapEncoder<A>;
    private readonly decoder: MapDecoder<A>;

    public constructor(builder: GroupBuilder<A, F>, to: (...values: F) => A) {
        super();
        this.encoder = builder.encoder();
        this.decoder = builder.decoder(to);
    }

    public override encode(value: A, prefix: NbtCompound): DataResult<NbtCompound> {
        return this.encoder(value, prefix);
    }

    public override decode(input: NbtCompound): DataResult<A> {
        return this.decoder(input);
    }
}


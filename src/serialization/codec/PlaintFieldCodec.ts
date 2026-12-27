import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {DataResult} from "../DataResult.ts";
import type {RecordBuilder} from "../RecordBuilder.ts";
import {MapCodec, type MapDecoder, type MapEncoder} from "../MapCodec.ts";
import {funName} from "../../utils/util.ts";
import {GroupBuilder} from "./GroupBuilder.ts";

export class PlaintFieldCodec<A, V extends readonly unknown[]> extends MapCodec<A> {
    private readonly encoder: MapEncoder<A>;
    private readonly decoder: MapDecoder<A>;

    public constructor(builder: GroupBuilder<A, V>, to: (...values: V) => A) {
        super();
        this.encoder = builder.encoder();
        this.decoder = builder.decoder(to);
    }

    public override encode(input: A, prefix: RecordBuilder): RecordBuilder {
        return this.encoder(input, prefix);
    }

    public override decode(input: NbtCompound): DataResult<A> {
        return this.decoder(input);
    }

    public override toString(): string {
        return `[PlaintFieldCodec] ${funName(this.encoder)}:${funName(this.decoder)}`;
    }
}


import type {Codec} from "../Codec.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {RecordBuilder} from "../RecordBuilder.ts";
import {DataResult} from "../DataResult.ts";
import {MapCodec} from "../MapCodec.ts";

export class FieldCodec<A> extends MapCodec<A> {
    private readonly key: string;
    private readonly codec: Codec<A>;

    public constructor(key: string, codec: Codec<A>) {
        super();
        this.key = key;
        this.codec = codec;
    }

    public override encode(input: A, prefix: RecordBuilder): RecordBuilder {
        return prefix.addStr(this.key, this.codec.encodeStart(input));
    }

    public override decode(input: NbtCompound): DataResult<A> {
        const element = input.get(this.key);
        return element == null
            ? DataResult.err(`Missing required field "${this.key}"`)
            : this.codec.decode(element);
    }

    public override toString(): string {
        return `[FieldCodec] (${this.key}) ${this.codec}`;
    }
}

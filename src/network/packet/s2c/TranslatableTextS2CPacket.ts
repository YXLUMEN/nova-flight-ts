import type {Payload} from "../../Payload.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import type {ClientPlayHandler} from "../../../client/network/handler/ClientPlayHandler.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";
import {MAX_TRANSLATION_DEPTH, TranslatableText, type TranslatableTextArg} from "../../../i18n/TranslatableText.ts";

const ARGUMENT_CODECS: PacketCodec<TranslatableTextArg>[] = new Array(17).fill(null);

export class TranslatableTextS2CPacket implements Payload {
    public static readonly ID: PayloadType<TranslatableTextS2CPacket> = payloadType('translatable_text');
    public static readonly CODEC: PacketCodec<TranslatableTextS2CPacket> = PacketCodecs.adapt2(
        PacketCodecs.STRING,
        val => val.key,
        PacketCodecs.listOf(argumentCodec(0)),
        val => val.args,
        TranslatableTextS2CPacket.new
    );

    public readonly key: string;
    public readonly args: TranslatableTextArg[];

    public constructor(key: string, args?: TranslatableTextArg[]) {
        this.key = key;
        this.args = args ?? [];
    }

    public static new(key: string, args: TranslatableTextArg[]): TranslatableTextS2CPacket {
        return new TranslatableTextS2CPacket(key, args);
    }

    public type(): PayloadType<TranslatableTextS2CPacket> {
        return TranslatableTextS2CPacket.ID;
    }

    public accept(listener: ClientPlayHandler): void {
        listener.onTranslateText(this);
    }
}

/**
 * Each argument is either a literal string or another translatable text.
 * `depth` is the nesting level of the argument inside the root text
 * (root arguments are depth 0). A nested text at depth N becomes level N + 1.
 * */
function argumentCodec(depth: number): PacketCodec<TranslatableTextArg> {
    const cached = ARGUMENT_CODECS[depth];
    if (cached) return cached;

    // A text nested at this depth may contain strings only once the max depth
    // is reached, which bounds both encoding and decoding recursion.
    const argsCodec = depth < MAX_TRANSLATION_DEPTH
        ? PacketCodecs.listOf(argumentCodec(depth + 1))
        : null;

    const codec = PacketCodecs.of<TranslatableTextArg>(
        (writer, arg) => {
            if (typeof arg === 'string') {
                writer.writeBoolean(false);
                writer.writeString(arg);
                return;
            }

            if (argsCodec === null) {
                throw new RangeError(`TranslatableText nesting exceeds maximum depth of ${MAX_TRANSLATION_DEPTH}`);
            }

            writer.writeBoolean(true);
            writer.writeString(arg.key);
            argsCodec.encode(writer, (arg.args as TranslatableTextArg[] | null) ?? []);
        },
        reader => {
            if (!reader.readBoolean()) return reader.readString();
            if (argsCodec === null) {
                throw new RangeError(`TranslatableText nesting exceeds maximum depth of ${MAX_TRANSLATION_DEPTH}`);
            }

            return new TranslatableText(reader.readString(), argsCodec.decode(reader));
        }
    );

    ARGUMENT_CODECS[depth] = codec;
    return codec;
}

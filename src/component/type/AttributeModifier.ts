import type {Codec} from "../../serialization/Codec.ts";
import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import {Identifier} from "../../registry/Identifier.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";
import {Codecs} from "../../serialization/Codecs.ts";

export const enum Operation {
    ADD,
    MULTIPLY,
}

export function isOperation(op: unknown): op is Operation {
    if (typeof op !== 'number') return false;
    if (!Number.isInteger(op)) return false;
    return op === Operation.ADD || op === Operation.MULTIPLY;
}

export class AttributeModifier {
    public static readonly CODEC: Codec<AttributeModifier> = Codecs.group<AttributeModifier>()
        .field(Codecs.field('id', Identifier.CODEC).for(val => val.id))
        .field(Codecs.field('amount', Codecs.filter(Codecs.DOUBLE, Number.isFinite)).for(val => val.amount))
        .field(Codecs.field('operation', Codecs.filter(Codecs.INT8, isOperation)).for(val => val.operation))
        .apply(AttributeModifier.new);

    public static readonly PACKET_CODEC: PacketCodec<AttributeModifier> = PacketCodecs.adapt3(
        Identifier.PACKET_CODEC,
        val => val.id,
        PacketCodecs.DOUBLE,
        val => val.amount,
        PacketCodecs.UINT8,
        val => val.operation,
        AttributeModifier.new
    );

    public readonly id: Identifier;
    public readonly amount: number;
    public readonly operation: Operation;

    public constructor(id: Identifier, amount: number, operation: Operation) {
        this.id = id;
        this.amount = amount;
        this.operation = operation;
    }

    public static new(id: Identifier, amount: number, operation: Operation) {
        return new AttributeModifier(id, amount, operation);
    }
}

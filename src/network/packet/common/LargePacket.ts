import type {Payload} from "../../Payload.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";

export abstract class LargePacket implements Payload {
    protected constructor(
        public readonly id: number,
        public readonly seq: number,
        public readonly buffer: Uint8Array<ArrayBuffer>,
        public readonly total: number,
        public readonly part: boolean,
        public readonly end: boolean,
    ) {
    }

    public abstract type(): PayloadType<LargePacket>;

    public accept(): void {
    }
}

export class Start extends LargePacket {
    public static readonly ID: PayloadType<LargePacket> = payloadType('large_packet_start');
    public static readonly CODEC: PacketCodec<LargePacket> = PacketCodecs.adapt2(
        PacketCodecs.VAR_UINT,
        val => val.id,
        PacketCodecs.VAR_UINT,
        val => val.total,
        (v1, v2) => new Start(v1, v2),
    );

    public constructor(id: number, total: number) {
        super(id, -1, null!, total, false, false);
    }

    public type(): PayloadType<LargePacket> {
        return Start.ID;
    }
}

export class Part extends LargePacket {
    public static readonly ID: PayloadType<LargePacket> = payloadType('large_packet_part');
    public static readonly CODEC: PacketCodec<LargePacket> = PacketCodecs.of(
        (writer, value) => {
            writer.writeVarUint(value.id);
            writer.writeVarUint(value.seq);
            writer.writeVarUint(value.buffer.length);
            writer.pushBytes(value.buffer);
        },
        reader => {
            const id = reader.readVarUint();
            const seq = reader.readVarUint();
            const len = reader.readVarUint();
            const buffer = reader.readSlice(len);
            return new Part(id, seq, buffer);
        }
    );

    public constructor(id: number, seq: number, buffer: Uint8Array<ArrayBuffer>) {
        super(id, seq, buffer, 0, true, false);
    }

    public type(): PayloadType<LargePacket> {
        return Part.ID;
    }
}

export class End extends LargePacket {
    public static readonly ID: PayloadType<LargePacket> = payloadType('large_packet_end');
    public static readonly CODEC: PacketCodec<LargePacket> = PacketCodecs.adapt(
        PacketCodecs.VAR_UINT,
        val => val.id,
        v => new End(v)
    );

    public constructor(id: number) {
        super(id, Infinity, null!, 0, false, true);
    }

    public type(): PayloadType<LargePacket> {
        return End.ID;
    }
}
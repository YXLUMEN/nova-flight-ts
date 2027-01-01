import type {Payload} from "../../Payload.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import type {Entity} from "../../../entity/Entity.ts";
import type {BinaryReader} from "../../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../../serialization/BinaryWriter.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";
import {decodeYaw, encodeYaw} from "../../../utils/net/net_util.ts";
import type {ClientPlayHandler} from "../../../client/network/handler/ClientPlayHandler.ts";

export class EntityPositionForceS2CPacket implements Payload {
    public static readonly ID: PayloadType<EntityPositionForceS2CPacket> = payloadType('entity_position_force');
    public static readonly CODEC: PacketCodec<EntityPositionForceS2CPacket> = PacketCodecs.of(this.write, this.reader);

    public readonly entityId: number;
    public readonly x: number;
    public readonly y: number;
    private readonly yawInt8: number;

    public constructor(entityId: number, x: number, y: number, yawInt8: number) {
        this.entityId = entityId;
        this.x = x;
        this.y = y;
        this.yawInt8 = yawInt8;
    }

    public static create(entity: Entity) {
        const pos = entity.positionRef;
        const x = pos.x;
        const y = pos.y;
        const yawByte = encodeYaw(entity.getYaw());
        return new EntityPositionForceS2CPacket(entity.getId(), x, y, yawByte);
    }

    private static reader(reader: BinaryReader) {
        return new EntityPositionForceS2CPacket(
            reader.readVarUint(),
            reader.readDouble(),
            reader.readDouble(),
            reader.readInt8()
        )
    }

    private static write(writer: BinaryWriter, value: EntityPositionForceS2CPacket): void {
        writer.writeVarUint(value.entityId);
        writer.writeDouble(value.x);
        writer.writeDouble(value.y);
        writer.writeInt8(value.yawInt8);
    }

    public type(): PayloadType<any> {
        return EntityPositionForceS2CPacket.ID;
    }

    public accept(listener: ClientPlayHandler): void {
        listener.onForceEntityPosition(this);
    }

    public get yaw() {
        return decodeYaw(this.yawInt8);
    }
}
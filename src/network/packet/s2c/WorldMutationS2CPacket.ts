import type {Payload} from "../../Payload.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import type {ClientPlayHandler} from "../../../client/network/handler/ClientPlayHandler.ts";
import type {WorldMutation} from "../../../world/element/WorldMutation.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";
import {MutationType} from "../../../world/element/MutationType.ts";

export class WorldMutationS2CPacket implements Payload {
    public static readonly ID: PayloadType<WorldMutationS2CPacket> = payloadType('world_mutation');
    public static readonly CODEC: PacketCodec<WorldMutationS2CPacket> = PacketCodecs.of(
        (writer, value) => {
            const type = value.mutation.type();
            MutationType.PACKET_CODEC.encode(writer, type);
            type.codec.encode(writer, value.mutation);
        },
        reader => {
            const type = MutationType.PACKET_CODEC.decode(reader);
            const mutation = type.codec.decode(reader);
            return new WorldMutationS2CPacket(mutation);
        }
    );

    public readonly mutation: WorldMutation;

    public constructor(mutation: WorldMutation) {
        this.mutation = mutation;
    }

    public type(): PayloadType<WorldMutationS2CPacket> {
        return WorldMutationS2CPacket.ID;
    }

    public accept(listener: ClientPlayHandler): void {
        listener.onMutation(this);
    }
}
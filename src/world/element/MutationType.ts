import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import type {WorldMutation} from "./WorldMutation.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";
import {Registries} from "../../registry/Registries.ts";

export class MutationType<T extends WorldMutation> {
    public static readonly PACKET_CODEC: PacketCodec<MutationType<any>> = PacketCodecs.registryValue(Registries.MUTATION);
    public readonly codec: PacketCodec<T>;

    public constructor(codec: PacketCodec<T>) {
        this.codec = codec;
    }

    public static create<T extends WorldMutation>(codec: PacketCodec<T>): MutationType<T> {
        return new MutationType(codec);
    }
}
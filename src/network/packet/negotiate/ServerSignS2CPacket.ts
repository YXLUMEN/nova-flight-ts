import type {Payload} from "../../Payload.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import type {ClientNegotiateHandler} from "../../../client/network/handler/ClientNegotiateHandler.ts";
import type {UUID} from "../../../type/types.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";

export class ServerSignS2CPacket implements Payload {
    public static readonly ID: PayloadType<ServerSignS2CPacket> = payloadType('server_sign');
    public static readonly CODEC: PacketCodec<ServerSignS2CPacket> = PacketCodecs.of(
        (writer, value) => {
            writer.writeUUID(value.serverId);
            writer.writeVarUint(value.identity.length);
            writer.pushBytes(value.identity);
            writer.writeVarUint(value.sig.length);
            writer.pushBytes(value.sig);
            writer.writeBoolean(value.requireLogin);
        },
        reader => new ServerSignS2CPacket(
            reader.readUUID(),
            reader.readSlice(reader.readVarUint()),
            reader.readSlice(reader.readVarUint()),
            reader.readBoolean(),
        )
    );

    /** 服务端稳定标识 */
    public readonly serverId: UUID;
    /** 服务端长期身份公钥（SPKI）,客户端据此做指纹比对。 */
    public readonly identity: Uint8Array<ArrayBuffer>;
    /** 身份私钥对 `authMessage(uuid, serverPub, clientPub, salt)` 的签名。 */
    public readonly sig: Uint8Array<ArrayBuffer>;
    /** 服务端是否要求账号凭据 */
    public readonly requireLogin: boolean;

    public constructor(
        uuid: UUID,
        identity: Uint8Array<ArrayBuffer>,
        sig: Uint8Array<ArrayBuffer>,
        requireLogin: boolean,
    ) {
        this.serverId = uuid;
        this.identity = identity;
        this.sig = sig;
        this.requireLogin = requireLogin;
    }

    public type(): PayloadType<ServerSignS2CPacket> {
        return ServerSignS2CPacket.ID;
    }

    public accept(listener: ClientNegotiateHandler): void {
        listener.onServerSign(this);
    }

    public estimateSize(): number {
        return 16 + 2 + this.identity.length + 2 + this.sig.length + 1;
    }

    public inTransition(): boolean {
        return true;
    }
}

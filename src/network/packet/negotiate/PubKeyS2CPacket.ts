import type {Payload} from "../../Payload.ts";
import type {PacketCodec} from "../../codec/PacketCodec.ts";
import type {ClientNegotiateHandler} from "../../../client/network/handler/ClientNegotiateHandler.ts";
import {payloadType, type PayloadType} from "../../PayloadType.ts";
import {PacketCodecs} from "../../codec/PacketCodecs.ts";

export class PubKeyS2CPacket implements Payload {
    public static readonly SALT_LEN = 16;

    public static readonly ID: PayloadType<PubKeyS2CPacket> = payloadType('server_pubkey');
    public static readonly CODEC: PacketCodec<PubKeyS2CPacket> = PacketCodecs.of(
        (writer, value) => {
            writer.writeVarUint(value.pubKey.length);
            writer.pushBytes(value.pubKey);
            writer.pushBytes(value.salt);
            writer.writeVarUint(value.identity.length);
            writer.pushBytes(value.identity);
            writer.writeVarUint(value.sig.length);
            writer.pushBytes(value.sig);
        },
        reader => {
            const key = reader.readSlice(reader.readVarUint());
            const salt = reader.readSlice(PubKeyS2CPacket.SALT_LEN);
            const identity = reader.readSlice(reader.readVarUint());
            const sig = reader.readSlice(reader.readVarUint());
            return new PubKeyS2CPacket(key, salt, identity, sig);
        }
    );

    // 本次会话的临时 ECDH 公钥
    public readonly pubKey: Uint8Array<ArrayBuffer>;
    public readonly salt: Uint8Array<ArrayBuffer>;
    // 服务端长期身份公钥(SPKI), 客户端据此做 TOFU/指纹比对
    public readonly identity: Uint8Array<ArrayBuffer>;
    // 身份私钥对 `authMessage(pubKey, salt, identity)` 的签名
    public readonly sig: Uint8Array<ArrayBuffer>;

    public constructor(
        key: Uint8Array<ArrayBuffer>,
        salt: Uint8Array<ArrayBuffer>,
        identity: Uint8Array<ArrayBuffer>,
        sig: Uint8Array<ArrayBuffer>,
    ) {
        this.pubKey = key;
        this.salt = salt;
        this.identity = identity;
        this.sig = sig;
    }

    public type(): PayloadType<PubKeyS2CPacket> {
        return PubKeyS2CPacket.ID;
    }

    public accept(listener: ClientNegotiateHandler): void {
        void listener.onServerPubKey(this);
    }

    public estimateSize(): number {
        return 4 + this.pubKey.length + PubKeyS2CPacket.SALT_LEN + this.identity.length + this.sig.length;
    }

    public inTransition(): boolean {
        return true;
    }
}

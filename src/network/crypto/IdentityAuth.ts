import type {UUID} from "../../type/types.ts";
import {BinaryWriter, type ByteSource} from "../../serialization/BinaryWriter.ts";
import {CRYPTO_SUITE_VERSION, SIGN_ALGORITHM} from "./CryptoSuite.ts";

/**
 * 服务端身份认证.
 *
 * 服务端持有一对长期 Ed25519 密钥（见 `ServerIdentity`）, 每次握手用它对
 * **本次会话的完整 transcript** 签名: `serverId + 双方临时公钥 + salt`.
 * 客户端据此确认"这次会话确实来自我认识的那个服务端".
 *
 * 签名放在加密通道建立之后发送（`ServerSignS2CPacket`）, 这样 serverId 不必出现在明文里,
 * 也不会给被动观察者留下服务器指纹.
 *
 * 注意: 这是连续性校验（类似 SSH known_hosts）, 不是权威性校验. 第一次连接仍然只能靠
 * TOFU 或邀请码里的指纹.
 */

/**
 * 签名覆盖的字节:
 * `'nf'` 域标记 || 套件版本(1) || serverId(16) || 服务端临时公钥 || 客户端临时公钥 || salt.
 */
export function authMessage(
    serverId: UUID,
    serverPub: ByteSource,
    clientPub: ByteSource,
    salt: ByteSource,
): Uint8Array<ArrayBuffer> {
    const writer = new BinaryWriter(2 + 1 + 16 + serverPub.byteLength + clientPub.byteLength + salt.byteLength);
    writer.writeInt16(0x6e66); // 'nf'
    writer.writeInt8(CRYPTO_SUITE_VERSION);
    writer.writeUUID(serverId);
    writer.pushBytes(serverPub);
    writer.pushBytes(clientPub);
    writer.pushBytes(salt);
    return writer.toUint8Array();
}

// 身份公钥的 SHA-256
export async function fingerprint(identity: ByteSource): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', identity));
}

// 用于存储和展示的短指纹. 前 16 字节 hex
export async function fingerprintHex(identity: ByteSource): Promise<string> {
    const digest = await fingerprint(identity);
    return digest.subarray(0, 16).toHex();
}

/** 3f2a9c11... -> 3f2a 9c11 ... */
export function formatFingerprint(hex: string): string {
    return hex.match(/.{1,4}/g)?.join(' ') ?? hex;
}

// 轻量验证封装,内容少且高度特化,所以不单开一个文件
export class IdentityAuth {
    public constructor(
        private readonly serverPub: ByteSource,
        private readonly clientPub: ByteSource,
        private readonly salt: ByteSource,
    ) {
    }

    public async verify(serverId: UUID, identity: ByteSource, sig: ByteSource) {
        const key = await crypto.subtle.importKey(
            'spki',
            identity,
            {name: SIGN_ALGORITHM},
            false,
            ['verify'],
        );

        return await crypto.subtle.verify(
            {name: SIGN_ALGORITHM},
            key,
            sig,
            authMessage(serverId, this.serverPub, this.clientPub, this.salt),
        );
    }
}

import type {UUID} from "../../type/types.ts";
import {BinaryWriter, type ByteSource} from "../../serialization/BinaryWriter.ts";

/**
 * 服务端身份认证。
 *
 * 服务端持有一对长期 ECDSA P-256 密钥（见 `ServerIdentity`），每次握手用它对
 * **本次会话的完整 transcript** 签名：`serverId + 双方临时公钥 + salt`。
 * 客户端据此确认"这次会话确实来自我认识的那个服务端"。
 *
 * 签名放在加密通道建立之后发送（`ServerSignS2CPacket`），这样 serverId 不必出现在明文里，
 * 也不会给被动观察者留下服务器指纹。
 *
 * 注意：这是连续性校验（类似 SSH known_hosts），不是权威性校验。第一次连接仍然只能靠
 * TOFU 或邀请码里的指纹。
 */

/** 签名覆盖的字节: `'nf'` 域标记 || serverId(16) || 服务端临时公钥 || 客户端临时公钥 || salt。 */
export function authMessage(
    serverId: UUID,
    serverPub: ByteSource,
    clientPub: ByteSource,
    salt: ByteSource,
): Uint8Array<ArrayBuffer> {
    const writer = new BinaryWriter(2 + 16 + serverPub.byteLength + clientPub.byteLength + salt.byteLength);
    writer.writeInt16(0x6e66); // 'nf'
    writer.writeUUID(serverId);
    writer.pushBytes(serverPub);
    writer.pushBytes(clientPub);
    writer.pushBytes(salt);
    return writer.toUint8Array();
}

/** 身份公钥的 SHA-256。 */
export async function fingerprint(identity: ByteSource): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', identity));
}

/** 用于存储和展示的短指纹. 前 8 字节 hex */
export async function fingerprintHex(identity: ByteSource): Promise<string> {
    const digest = await fingerprint(identity);
    return digest.subarray(0, 8).toHex();
}

/** 用身份公钥校验本次会话的签名。 */
export async function verifyIdentity(
    serverId: UUID,
    serverPub: ByteSource,
    clientPub: ByteSource,
    salt: ByteSource,
    identity: ByteSource,
    sig: ByteSource,
): Promise<boolean> {
    const key = await crypto.subtle.importKey(
        'spki',
        identity,
        {name: 'ECDSA', namedCurve: 'P-256'},
        false,
        ['verify'],
    );

    return await crypto.subtle.verify(
        {name: 'ECDSA', hash: 'SHA-256'},
        key,
        sig,
        authMessage(serverId, serverPub, clientPub, salt),
    );
}

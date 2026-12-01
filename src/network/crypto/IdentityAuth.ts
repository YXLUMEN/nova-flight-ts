import {BinaryWriter, type ByteSource} from "../../serialization/BinaryWriter.ts";

/** `'nf'` 域标记 || 临时公钥 || salt || 身份公钥 */
export function authMessage(
    pubKey: ByteSource,
    salt: ByteSource,
    identity: ByteSource,
): Uint8Array<ArrayBuffer> {
    const writer = new BinaryWriter(2 + pubKey.byteLength + salt.byteLength + identity.byteLength);
    writer.writeInt16(0x6e66); // 'nf'
    writer.pushBytes(pubKey);
    writer.pushBytes(salt);
    writer.pushBytes(identity);
    return writer.toUint8Array();
}

/** 身份公钥的 SHA-256, 用作 HKDF info 的一部分, 把派生的会话密钥绑定到具体身份. */
export async function fingerprint(identity: ByteSource): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', identity));
}

/** 用于存储和展示的短指纹(前 8 字节 hex). */
export async function fingerprintHex(identity: ByteSource): Promise<string> {
    const digest = await fingerprint(identity);
    return digest.subarray(0, 8).toHex();
}

/** 用身份公钥校验临时公钥的签名. */
export async function verifyIdentity(
    pubKey: ByteSource,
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
        authMessage(pubKey, salt, identity),
    );
}

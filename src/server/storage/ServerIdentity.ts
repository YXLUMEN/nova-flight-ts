import type {IndexedDBHelper} from "../../database/IndexedDBHelper.ts";
import {fingerprint} from "../../network/crypto/IdentityAuth.ts";

const STORE = 'identity';
const RECORD_NAME = 'server_identity';
const CURVE = {name: 'ECDSA', namedCurve: 'P-256'} as const;

/**
 * Node 服务端, 需要把这里改成存 PKCS#8 字节
 * (Node 的 IndexedDB 实现通常不支持克隆 CryptoKey).
 */
export class ServerIdentity {
    private record: IdentityRecord = null!;
    private idFingerprint: Uint8Array<ArrayBuffer> = null!;

    public publicKey(): Uint8Array<ArrayBuffer> {
        return this.record.publicKey;
    }

    /** 身份公钥的 SHA-256, 参与 HKDF info */
    public fingerprint(): Uint8Array<ArrayBuffer> {
        return this.idFingerprint;
    }

    public async sign(data: BufferSource): Promise<Uint8Array<ArrayBuffer>> {
        const privateKey = this.record.privateKey;
        const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, privateKey, data);
        return new Uint8Array(sig);
    }

    public async load(db: IndexedDBHelper): Promise<void> {
        if (this.record) return;

        const found = (await db.get<IdentityRecord>(STORE, RECORD_NAME)).unwrap();
        if (found) {
            this.record = found;
            this.idFingerprint = await fingerprint(found.publicKey);
            return;
        }

        // 需要用 SPKI 导出公钥. 随后把私钥重新导入为不可导出,
        // 导出的 PKCS#8 立刻清零.
        const pair = await crypto.subtle.generateKey(CURVE, true, ['sign', 'verify']) as CryptoKeyPair;
        const publicKey = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
        const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
        const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, CURVE, false, ['sign']);
        new Uint8Array(pkcs8).fill(0);

        const record: IdentityRecord = {name: RECORD_NAME, privateKey, publicKey};
        (await db.add(STORE, record)).unwrap();

        this.record = record;
        this.idFingerprint = await fingerprint(record.publicKey);
    }
}

interface IdentityRecord {
    name: string;
    /** 不可导出的私钥.存进 IndexedDB 后只能用来签名, 无法被脚本读出字节. */
    privateKey: CryptoKey;
    /** SPKI 编码的公钥, 随握手发给客户端并长期展示. */
    publicKey: Uint8Array<ArrayBuffer>;
}
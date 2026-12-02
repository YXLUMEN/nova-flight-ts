import type {UUID} from "../../type/types.ts";
import type {IndexedDBHelper} from "../../database/IndexedDBHelper.ts";
import {SIGN_ALGORITHM} from "../../network/crypto/CryptoSuite.ts";

const STORE = 'identity';
const RECORD_NAME = 'server_identity';
const ALGORITHM = {name: SIGN_ALGORITHM} as const;

/**
 * Node 服务端, 需要把这里改成存 PKCS#8 字节
 * (Node 的 IndexedDB 实现通常不支持克隆 CryptoKey).
 */
export class ServerIdentity {
    private record: IdentityRecord = null!;

    public serverId(): UUID {
        return this.record.serverId;
    }

    public publicKey(): Uint8Array<ArrayBuffer> {
        return this.record.publicKey;
    }

    public async sign(data: BufferSource): Promise<Uint8Array<ArrayBuffer>> {
        const sig = await crypto.subtle.sign(ALGORITHM, this.record.privateKey, data);
        return new Uint8Array(sig);
    }

    public async load(db: IndexedDBHelper): Promise<void> {
        if (this.record) return;

        const found = (await db.get<IdentityRecord>(STORE, RECORD_NAME)).unwrap();
        if (found) {
            // 旧记录可能没有 serverId
            if (!found.serverId) {
                found.serverId = crypto.randomUUID();
                (await db.update(STORE, found)).unwrap();
            }

            // 旧记录是 ECDSA P-256, 不能直接当 Ed25519 私钥使用.
            // 保留 serverId、轮换 identity: 已固定的客户端会进入 CHANGED 提示,
            // 这是有意的安全行为, 而不是静默换一个新 serverId.
            if (found.algorithm !== SIGN_ALGORITHM) {
                const rotated = await this.createIdentity(found.serverId);
                (await db.update(STORE, rotated)).unwrap();
                this.record = rotated;
                console.log('[Server] Rotated server identity to Ed25519; pinned clients will see a CHANGED prompt');
                return;
            }

            this.record = found;
            return;
        }

        const record = await this.createIdentity(crypto.randomUUID());
        (await db.add(STORE, record)).unwrap();
        this.record = record;
    }

    private async createIdentity(serverId: UUID): Promise<IdentityRecord> {
        // 生成可导出的密钥对, 导出 SPKI 公钥和 PKCS#8 私钥, 
        // 随后把私钥重新导入为不可导出, 并立刻清零 PKCS#8 字节.
        const pair = await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']) as CryptoKeyPair;
        const publicKey = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
        const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
        const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, ALGORITHM, false, ['sign']);
        new Uint8Array(pkcs8).fill(0);

        return {
            name: RECORD_NAME,
            serverId,
            algorithm: SIGN_ALGORITHM,
            privateKey,
            publicKey,
        };
    }
}

interface IdentityRecord {
    name: string;
    // 服务端稳定标识
    serverId: UUID;
    // 生成该身份时使用的签名算法; 旧记录没有该字段, 视为 P-256 并轮换.
    algorithm?: string;
    // 不可导出的私钥.存进 IndexedDB 后只能用来签名, 无法被脚本读出字节.
    privateKey: CryptoKey;
    // SPKI 编码的公钥, 随握手发给客户端并长期展示.
    publicKey: Uint8Array<ArrayBuffer>;
}

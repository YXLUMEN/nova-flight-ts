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
        if (!found) {
            await this.rotate(db, crypto.randomUUID());
            return;
        }

        // 旧记录是 ECDSA P-256, 不能直接当 Ed25519 私钥使用.
        // 保留 serverId、轮换 identity: 已固定的客户端会进入 CHANGED 提示,
        // 这是有意的安全行为, 而不是静默换一个新 serverId.
        if (found.algorithm !== SIGN_ALGORITHM) {
            await this.rotate(db, found.serverId);
            return;
        }
        this.record = found;
    }

    private async rotate(db: IndexedDBHelper, serverId: UUID) {
        const rotated = await this.createIdentity(serverId);
        (await db.update(STORE, rotated)).unwrap();
        this.record = rotated;
    }

    private async createIdentity(serverId: UUID): Promise<IdentityRecord> {
        const pair = await crypto.subtle.generateKey(ALGORITHM, false, ['sign']);
        const publicKey = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
        const privateKey = pair.privateKey;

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
    readonly name: string;
    // 服务端稳定标识
    readonly serverId: UUID;
    // 生成该身份时使用的签名算法. 虽然 CryptoKey 有这个字段, 显式说明可能更方便统计.
    readonly algorithm?: string;
    // 不可导出的私钥. 存进 IndexedDB 后只能用来签名, 无法被脚本读出字节.
    readonly privateKey: CryptoKey;
    // SPKI 编码的公钥, 随握手发给客户端并长期展示.
    readonly publicKey: Uint8Array<ArrayBuffer>;
}

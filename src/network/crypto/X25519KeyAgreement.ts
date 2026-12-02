import {IllegalStateError} from "../../type/errors.ts";
import {BinaryWriter, type ByteSource} from "../../serialization/BinaryWriter.ts";
import {CRYPTO_SUITE_VERSION, KDF_HASH, KEX_ALGORITHM} from "./CryptoSuite.ts";

const ALGORITHM = {name: KEX_ALGORITHM} as const;
const KEY_BITS = 256;

export class X25519KeyAgreement {
    private self: CryptoKeyPair | null = null;
    private pubCache: ArrayBuffer | null = null;

    public async generate() {
        if (this.self) throw new IllegalStateError('Already gen key pair');
        this.self = await crypto.subtle.generateKey(
            ALGORITHM,
            false,
            ['deriveBits'],
        ) as CryptoKeyPair;
        this.pubCache = null;
    }

    /** SPKI 编码的公钥, 直接放进 `PubKeyS2CPacket` / `PubKeyC2SPacket` */
    public async publicKey() {
        if (!this.self) throw new IllegalStateError('Missing key pair');
        return this.pubCache ??= await crypto.subtle.exportKey('spki', this.self.publicKey);
    }

    public importPublicKey(pubKey: ByteSource) {
        return crypto.subtle.importKey(
            'spki',
            pubKey,
            ALGORITHM,
            false,
            [],
        );
    }

    public async deriveKey(
        peerPub: CryptoKey,
        salt: ByteSource,
        info: ByteSource,
        usages: KeyUsage[]
    ) {
        if (!this.self) throw new IllegalStateError();

        const sharedSecret = await crypto.subtle.deriveBits(
            {name: KEX_ALGORITHM, public: peerPub},
            this.self.privateKey,
            KEY_BITS,
        );

        // RFC 7748 §6.1: 小阶点会得到全零共享密钥
        // 合法环境不应该出现这个问题
        const shared = new Uint8Array(sharedSecret);
        if (shared.every(byte => byte === 0)) {
            throw new Error('X25519 produced an all-zero shared secret');
        }

        const hkdfKey = await crypto.subtle.importKey(
            'raw',
            sharedSecret,
            'HKDF',
            false,
            ['deriveKey'],
        );

        return await crypto.subtle.deriveKey(
            {name: 'HKDF', hash: KDF_HASH, salt, info},
            hkdfKey,
            {name: 'AES-GCM', length: 256},
            false,
            usages,
        );
    }

    /** `'nf'` 域标记 + 套件版本 + 双方公钥，作为 HKDF 的 transcript info */
    public static async transcriptInfo(pubA: ByteSource, pubB: ByteSource) {
        const writer = new BinaryWriter(2 + 1 + pubA.byteLength + pubB.byteLength);
        writer.writeInt16(0x6e66); // 'nf'
        writer.writeInt8(CRYPTO_SUITE_VERSION);
        writer.pushBytes(pubA);
        writer.pushBytes(pubB);
        const hash = await crypto.subtle.digest('SHA-256', writer.toUint8Array());
        return new Uint8Array(hash);
    }
}

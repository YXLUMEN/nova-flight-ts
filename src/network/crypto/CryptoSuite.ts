import type {Comparable} from "../../type/Comparable.ts";

export const CRYPTO_SUITE_VERSION = 2;
export const KEX_ALGORITHM = 'X25519' as const;
export const SIGN_ALGORITHM = 'Ed25519' as const;
export const KDF_HASH = 'SHA-256' as const;

/**
 * 仅用于参与 `Protocols.VERSION` 的哈希. 这样协议版本会随加密套件变化.
 */
export class CryptoSuite implements Comparable {
    public equals(other: unknown): boolean {
        return other instanceof CryptoSuite;
    }

    public hashCode(): number {
        return CRYPTO_SUITE_VERSION;
    }
}

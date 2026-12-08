// 2^32 / 2^64, Used to split number into 3 32-bit words
const TWO32 = 0x100000000;
const TWO64 = 0x10000000000000000;

// Only retained lower 96 bits of bigint
const MASK96 = (1n << 96n) - 1n;

// splitmix32 increment
const GOLDEN32 = 0x9E3779B9;

export class Seed {
    private readonly w0: number;
    private readonly w1: number;
    private readonly w2: number;

    public constructor(seed: number | bigint | Uint32Array) {
        if (typeof seed === 'number') {
            if (!Number.isSafeInteger(seed)) {
                throw new Error(
                    `Numeric seed must be a safe integer (use bigint beyond 2^53): ${seed}`
                );
            }
            if (seed < 0) {
                throw new Error(`Numeric seed must be non-negative: ${seed}`);
            }
            this.w0 = seed >>> 0;
            this.w1 = Math.floor(seed / TWO32) >>> 0;
            this.w2 = Math.floor(seed / TWO64) >>> 0;
        } else if (typeof seed === 'bigint') {
            if (seed < 0n) {
                throw new Error(`Numeric seed must be non-negative: ${seed}`);
            }

            const masked = seed & MASK96;
            this.w0 = Number(masked & 0xFFFFFFFFn);
            this.w1 = Number((masked >> 32n) & 0xFFFFFFFFn);
            this.w2 = Number(masked >> 64n);
        } else if (seed instanceof Uint32Array) {
            if (seed.length !== 3) {
                throw new Error(`Seed array length must be 3, got ${seed.length}`);
            }
            this.w0 = seed[0];
            this.w1 = seed[1];
            this.w2 = seed[2];
        } else {
            throw new Error(`Seed expects a number, bigint or Uint32Array, got ${typeof seed}`);
        }
    }

    /** raw 96 bit */
    public toBigInt(): bigint {
        return BigInt(this.w0) | (BigInt(this.w1) << 32n) | (BigInt(this.w2) << 64n);
    }

    public toWords(): Uint32Array {
        const out = new Uint32Array(3);
        out[0] = this.w0;
        out[1] = this.w1;
        out[2] = this.w2;
        return out;
    }

    public toString(): string {
        return this.toBigInt().toString(10);
    }

    public equals(other: Seed): boolean {
        return this.w0 === other.w0 && this.w1 === other.w1 && this.w2 === other.w2;
    }

    /**
     * 将 96-bit 熵展开为 n 个 u32.
     * - 每个输出字都独立混合整份 96 bit 熵
     * - stream 用于从同一份熵分流; 不同 (种子, stream) 组合统计无关
     * - 相邻数字种子同样互不相关
     */
    public expand(count: number, stream: number = 0): Uint32Array<ArrayBuffer> {
        if (!Number.isInteger(count) || count < 0) {
            throw new Error(`count must be a non-negative integer, got ${count}`);
        }

        const w0 = this.w0;
        const w1 = this.w1;
        const w2 = this.w2;
        const out = new Uint32Array(count);

        let h = Seed.mix32(GOLDEN32 ^ (stream >>> 0));
        for (let i = 0; i < count; i++) {
            h = Seed.mix32((h + i) | 0);
            let z = Seed.mix32(h ^ w0);
            z = Seed.mix32(z ^ w1);
            z = Seed.mix32(z ^ w2);
            out[i] = z;
        }
        return out;
    }

    /** murmur3 fmix32: 32-bit mixing */
    private static mix32(x: number): number {
        x = Math.imul(x ^ (x >>> 16), 0x85EBCA6B);
        x = Math.imul(x ^ (x >>> 13), 0xC2B2AE35);
        return x ^ (x >>> 16);
    }

    public static generate(): Seed {
        const rv = new Uint32Array(3);
        crypto.getRandomValues(rv);
        return new Seed(rv);
    }

    public static fromString(text: string): Seed {
        const bytes = new TextEncoder().encode(text);
        // 三个不同的初值分别喂给三路状态, 避免对称性
        let h0 = GOLDEN32;
        let h1 = GOLDEN32 ^ 0xFFFF;
        let h2 = GOLDEN32 ^ 0xD6E8FEB8;
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            h0 = Seed.mix32((h0 + b + i) | 0);
            h1 = Seed.mix32((h1 ^ h0) + b);
            h2 = Seed.mix32((h2 + h1) ^ b);
        }
        // 最终混合并混入长度, 确保首尾字节都影响全部输出字
        const w = new Uint32Array(3);
        w[0] = Seed.mix32(h0 ^ bytes.length);
        w[1] = Seed.mix32(h1 ^ ((bytes.length << 1) | 0));
        w[2] = Seed.mix32(h2 ^ Math.imul(bytes.length, 0x9E3779B1));
        return new Seed(w);
    }
}

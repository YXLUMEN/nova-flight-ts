import type {Comparable} from "../../src/type/Comparable.ts";

export function randomXor32(seed: number): () => number {
    let state = seed;
    return () => {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state;
    }
}

export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), 1 | t);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
    };
}

export /** 测试键: equals 只看 id, hashCode 可单独指定, 用来构造哈希冲突. */
class Key implements Comparable {
    public readonly id: number;
    private readonly hash: number;

    public constructor(id: number, hash: number = id) {
        this.id = id;
        this.hash = hash;
    }

    public equals(other: unknown): boolean {
        return other instanceof Key && other.id === this.id;
    }

    public hashCode(): number {
        return this.hash;
    }
}

export function key(id: number, hash: number = id): Key {
    return new Key(id, hash);
}
import type {Comparable} from "../../src/type/Comparable.ts";

/** 测试键: equals 只看 id, hashCode 可单独指定, 用来构造哈希冲突. */
export class Key implements Comparable {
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

export /** 测试元素: equals 只看 id, hashCode 可单独指定, 用来构造哈希冲突. */
class Item implements Comparable {
    public readonly id: number;
    private readonly hash: number;

    public constructor(id: number, hash: number = id) {
        this.id = id;
        this.hash = hash;
    }

    public equals(other: unknown): boolean {
        return other instanceof Item && other.id === this.id;
    }

    public hashCode(): number {
        return this.hash;
    }
}

export function item(id: number, hash: number = id): Item {
    return new Item(id, hash);
}
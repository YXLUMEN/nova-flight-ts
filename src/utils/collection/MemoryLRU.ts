import type {BiConsumer, Return} from "../../type/types.ts";

export class MemoryLRU<K, V extends NonNullable<unknown>> implements Map<K, V> {
    public readonly [Symbol.toStringTag]: string = 'MemoryLRU';

    private readonly cacheMap = new Map<K, V>();
    private readonly capacity: number;
    private readonly onRemove: BiConsumer<K, V | null> | null;

    public constructor(capacity: number, onRemove?: BiConsumer<K, V | null>) {
        this.capacity = Math.max(1, Math.floor(capacity));
        this.onRemove = onRemove ?? null;
    }

    public get(key: K): V | undefined {
        const value = this.cacheMap.get(key);
        if (value === undefined) return undefined;

        this.cacheMap.delete(key);
        this.cacheMap.set(key, value);
        return value;
    }

    public set(key: K, value: V): this {
        if (this.cacheMap.has(key)) this.cacheMap.delete(key);
        this.cacheMap.set(key, value);

        if (this.cacheMap.size <= this.capacity) return this;

        const oldest = this.cacheMap.keys().next().value;
        if (oldest === undefined) return this;

        const ov = this.cacheMap.get(oldest);
        this.cacheMap.delete(oldest);
        this.notify(oldest, ov);
        return this;
    }

    public has(key: K): boolean {
        return this.cacheMap.has(key);
    }

    public delete(key: K): boolean {
        if (!this.cacheMap.has(key)) return false;

        const value = this.cacheMap.get(key)!;
        this.cacheMap.delete(key);
        this.notify(key, value);
        return true;
    }

    public clear(): void {
        if (this.notify) {
            for (const [k, v] of this.cacheMap) this.notify(k, v);
        }
        this.cacheMap.clear();
    }

    public forEach(callbackfn: (value: V, key: K, map: Map<K, V>) => void, thisArg?: any): void {
        for (const [key, value] of this.entries()) {
            callbackfn.call(thisArg, value, key, this);
        }
    }

    public entries(): MapIterator<[K, V]> {
        return this.cacheMap.entries();
    }

    public keys(): MapIterator<K> {
        return this.cacheMap.keys();
    }

    public values() {
        return this.cacheMap.values();
    }

    public getOrInsert(key: K, defaultValue: V): V {
        if (this.has(key)) {
            return this.get(key)!;
        }

        this.set(key, defaultValue);
        return defaultValue;
    }

    public getOrInsertComputed(key: K, callback: Return<K, V>): V {
        if (this.has(key)) {
            return this.get(key)!;
        }

        const newValue = callback(key);
        this.set(key, newValue);
        return newValue;
    }

    public [Symbol.iterator](): MapIterator<[K, V]> {
        return this.cacheMap.entries();
    }

    public get size() {
        return this.cacheMap.size;
    }

    private notify(k: K, v: V | null = null): void {
        try {
            this.onRemove?.(k, v);
        } catch {
        }
    }
}
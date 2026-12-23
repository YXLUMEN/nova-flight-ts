export interface MapLike<K, V> extends Iterable<[K, V]> {
    set(key: K, value: V): MapLike<K, V>;

    get(key: K): V | undefined;

    has(key: K): boolean;

    delete(key: K): boolean;
}
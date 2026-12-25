import {type DataComponentType} from "./DataComponentType.ts";
import type {ComponentMap} from "./ComponentMap.ts";
import {mapsEqual} from "../utils/collection/equal.ts";
import {hashMap} from "../utils/hash.ts";

export class SimpleComponentMap implements ComponentMap {
    public readonly map: Map<DataComponentType<any>, any>;

    public constructor(map: Map<DataComponentType<any>, any> | null = null) {
        this.map = map ? map : new Map();
    }

    public get<T>(type: DataComponentType<T>): T | null {
        return this.map.get(type) ?? null;
    }

    public set<T>(type: DataComponentType<T>, value: T | null): void {
        this.map.set(type, value);
    }

    public has<T>(type: DataComponentType<T>): boolean {
        return this.map.has(type);
    }

    public getOr<T>(type: DataComponentType<T>, fallback: T): T {
        const component: T | undefined = this.map.get(type);
        return component !== undefined ? component : fallback;
    }

    public size(): number {
        return this.map.size;
    }

    public iter(): Iterable<[DataComponentType<any>, any]> {
        return this.map.entries();
    }

    public hashCode(): number {
        return hashMap(this.map);
    }

    public equals(o: Object): boolean {
        return this === o ? true :
            o instanceof SimpleComponentMap &&
            mapsEqual(this.map, o.map);
    }
}
import type {DataComponentType} from "./DataComponentType.ts";
import type {ComponentMap} from "./ComponentMap.ts";
import {mapsEqual} from "../utils/collection/equal.ts";

export class SimpleComponentMap implements ComponentMap {
    public static readonly EMPTY = new SimpleComponentMap(null);

    private readonly prototype: Map<DataComponentType<any>, any>;

    public constructor(components: ComponentMap | null = null) {
        this.prototype = components ? new Map(components.getComponents()) : new Map();
    }

    public get<T>(type: DataComponentType<T>): T | null {
        return this.prototype.get(type) ?? null;
    }

    public set<T>(type: DataComponentType<T>, value: T | null): void {
        this.prototype.set(type, value);
    }

    public has<T>(type: DataComponentType<T>): boolean {
        return this.prototype.has(type);
    }

    public getOr<T>(type: DataComponentType<T>, fallback: T): T {
        const component = this.prototype.get(type);
        return component !== undefined ? component : fallback;
    }

    public contains(type: DataComponentType<any>): boolean {
        return this.get(type) != null;
    }

    public size(): number {
        return this.prototype.size;
    }

    public copy() {
        return new SimpleComponentMap(this);
    }

    public equals(o: Object): boolean {
        return this === o ? true :
            o instanceof SimpleComponentMap &&
            mapsEqual(this.prototype, o.prototype);
    }

    public getComponents(): Map<DataComponentType<any>, any> {
        return this.prototype;
    }
}
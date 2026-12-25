import type {ComponentMap} from "./ComponentMap.ts";
import type {DataComponentType} from "./DataComponentType.ts";
import {hashObject} from "../utils/hash.ts";

export class EmptyComponent implements ComponentMap {
    public static readonly INSTANCE = new EmptyComponent();

    private constructor() {
    }

    public get<T>(): T | null {
        return null;
    }

    public has(): boolean {
        return false;
    }

    public size(): number {
        return 0;
    }

    public* iter(): Iterable<[DataComponentType<any>, any]> {
    }

    public equals(other: unknown): boolean {
        return other === EmptyComponent.INSTANCE;
    }

    public hashCode(): number {
        return hashObject(this);
    }
}
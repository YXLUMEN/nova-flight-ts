import type {DataComponentType} from "./DataComponentType.ts";
import type {Comparable} from "../type/Comparable.ts";

export interface ComponentMap extends Comparable {
    get<T>(type: DataComponentType<T>): T | null;

    has<T>(type: DataComponentType<T>): boolean;

    size(): number;

    iter(): Iterable<[DataComponentType<any>, any]>;
}
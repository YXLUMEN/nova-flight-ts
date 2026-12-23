import type {DataComponentType} from "./DataComponentType.ts";
import type {ComponentMap} from "./ComponentMap.ts";
import {ComponentChange, type ComponentChanges} from "./ComponentChanges.ts";
import {mapsEqual} from "../utils/collection/equal.ts";
import {Optional} from "../utils/Optional.ts";

export class PatchComponentMap implements ComponentMap {
    private readonly prototype: Map<DataComponentType<any>, any>;
    private patch: Map<DataComponentType<any>, Optional<any>>;
    private copyOnWrite: boolean;

    public constructor(prototype: ComponentMap);
    public constructor(prototype: ComponentMap, patch: Map<DataComponentType<any>, Optional<any>>, copyOnWrite: boolean);
    public constructor(prototype: ComponentMap, patch?: Map<DataComponentType<any>, Optional<any>>, copyOnWrite = true) {
        this.prototype = prototype.getComponents();
        this.patch = patch ?? new Map();
        this.copyOnWrite = copyOnWrite;
    }

    public static create(base: ComponentMap, changes: ComponentChanges) {
        if (this.shouldReuseChangesMap(base, changes)) {
            return new PatchComponentMap(base, changes, true);
        }

        const cMap = new PatchComponentMap(base);
        cMap.applyChanges(changes);
        return cMap;
    }

    private static shouldReuseChangesMap(base: ComponentMap, changes: Map<DataComponentType<any>, Optional<any>>): boolean {
        for (const [type, optional] of changes) {
            const object = base.get(type);
            if (optional.isPresent() && optional.get() === object) {
                return false;
            }
            if (optional.isEmpty() && object === null) {
                return false;
            }
        }

        return true;
    }

    public get<T>(type: DataComponentType<T>): T | null {
        const changed = this.patch.get(type);
        return changed !== undefined ? changed.orElse(null) : this.prototype.get(type) ?? null;
    }

    public getOr<T>(type: DataComponentType<T>, fallback: T): T {
        const component = this.get(type);
        return component !== null ? component : fallback;
    }

    public set<T>(type: DataComponentType<T>, value: T | null): void {
        this.onWrite();

        const object = this.prototype.get(type);
        if (value === object) {
            this.patch.delete(type);
        } else {
            this.patch.set(type, Optional.ofNullable(value));
        }
    }

    public remove<T>(type: DataComponentType<T>): void {
        this.onWrite();

        const object = this.prototype.get(type);
        if (object !== null) {
            this.patch.set(type, Optional.empty());
        } else {
            this.patch.delete(type);
        }
    }

    /** @deprecated */
    public removeChange<T>(type: DataComponentType<T>): boolean {
        this.onWrite();
        return this.patch.delete(type);
    }

    public applyChanges(changes: ComponentChanges): void {
        this.onWrite();

        for (const [type, option] of changes) {
            this.applyChange(type, option);
        }
    }

    public applyChange(type: DataComponentType<any>, optional: Optional<any>) {
        const value = this.prototype.get(type) ?? null;
        if (optional.isPresent()) {
            if (optional.get() === value) {
                this.patch.delete(type);
            } else {
                this.patch.set(type, optional);
            }
        } else if (value !== null) {
            this.patch.set(type, Optional.empty());
        } else {
            this.patch.delete(type);
        }
    }

    public setChanges(changes: ComponentChanges): void {
        this.onWrite();
        this.patch.clear();
        changes.entries().forEach(component => {
            this.patch.set(component[0], component[1]);
        });
    }

    public has<T>(type: DataComponentType<T>): boolean {
        return this.prototype.has(type);
    }

    public contains(type: DataComponentType<any>): boolean {
        return this.get(type) != null;
    }

    public size(): number {
        return this.prototype.size;
    }

    public getComponents(): Map<DataComponentType<any>, any> {
        return this.prototype;
    }

    public getChanges(): ComponentChanges {
        if (this.patch.size === 0) {
            return ComponentChange.EMPTY;
        }
        this.copyOnWrite = true;
        return this.patch;
    }

    private onWrite(): void {
        if (this.copyOnWrite) {
            this.patch = new Map(this.patch);
            this.copyOnWrite = false;
        }
    }

    public copy() {
        this.copyOnWrite = true;
        return new PatchComponentMap(this, this.patch, true);
    }

    public equals(o: Object): boolean {
        return this === o ? true :
            o instanceof PatchComponentMap &&
            mapsEqual(this.prototype, o.prototype);
    }
}
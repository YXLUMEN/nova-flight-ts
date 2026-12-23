import type {DataComponentType} from "./DataComponentType.ts";
import type {ComponentMap} from "./ComponentMap.ts";
import type {Comparable} from "../type/Comparable.ts";
import {ComponentChange, type ComponentChanges} from "./ComponentChanges.ts";
import {mapsEqual} from "../utils/collection/equal.ts";
import {hashMap} from "../utils/hash.ts";
import {Removed} from "./Removed.ts";

export class PatchComponentMap implements ComponentMap, Comparable {
    private readonly prototype: Prototype;
    private patch: PatchMap;
    private copyOnWrite: boolean;

    public constructor(prototype: ComponentMap);
    public constructor(prototype: ComponentMap, patch: PatchMap, copyOnWrite: boolean);
    public constructor(prototype: ComponentMap, patch?: PatchMap, copyOnWrite = true) {
        this.prototype = prototype.getComponents();
        this.patch = patch ?? new Map();
        this.copyOnWrite = copyOnWrite;
    }

    public static from(base: ComponentMap, changes: ComponentChanges) {
        if (this.shouldReuseChangesMap(base, changes)) {
            return new PatchComponentMap(base, changes, true);
        }

        const patched = new PatchComponentMap(base);
        patched.applyChanges(changes);
        return patched;
    }

    private static shouldReuseChangesMap(prototype: ComponentMap, changes: PatchMap): boolean {
        for (const [type, value] of changes) {
            const defaultValue = prototype.get(type);
            if (value === defaultValue) return false;
            if (Removed.isNotRemoved(value) || defaultValue != null) return false;
        }

        return true;
    }

    public get<T>(type: DataComponentType<T>): T | null {
        const changed: T | undefined = this.patch.get(type);
        return changed !== undefined ? Removed.toNull(changed) : this.prototype.get(type) ?? null;
    }

    public getOr<T>(type: DataComponentType<T>, fallback: T): T {
        return this.get(type) ?? fallback;
    }

    public set<T>(type: DataComponentType<T>, value: T | null): void {
        this.onWrite();

        const defaultValue: T | undefined = this.prototype.get(type);
        if (value === defaultValue) {
            this.patch.delete(type);
        } else {
            this.patch.set(type, Removed.toRemoved(value));
        }
    }

    public remove<T>(type: DataComponentType<T>): void {
        this.onWrite();

        if (this.prototype.has(type)) {
            this.patch.set(type, Removed.INSTANCE);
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

    public applyChange(type: DataComponentType<any>, value: PatchValue) {
        const defaultValue = this.prototype.get(type);

        if (Removed.isNotRemoved(value)) {
            if (value === defaultValue) {
                this.patch.delete(type);
            } else {
                this.patch.set(type, value);
            }
        } else if (defaultValue != null) {
            this.patch.set(type, Removed.INSTANCE);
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

    public getComponents(): Prototype {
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

    public hashCode(): number {
        return hashMap(this.prototype) + hashMap(this.patch) * 31;
    }

    public equals(o: unknown): boolean {
        return this === o ? true :
            o instanceof PatchComponentMap &&
            mapsEqual(this.prototype, o.prototype) &&
            mapsEqual(this.patch, o.patch);
    }
}

type PatchValue = NonNullable<any> | Removed;
type PatchMap = Map<DataComponentType<any>, PatchValue>;
type Prototype = Map<DataComponentType<any>, any>;
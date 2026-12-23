import type {Identifier} from "./Identifier.ts";
import type {HashMap} from "../utils/collection/HashMap.ts";
import type {TagKey} from "./tag/TagKey.ts";
import type {IndexedIterable} from "../utils/collection/IndexedIterable.ts";
import {RegistryKey} from "./RegistryKey.ts";
import {RegistryEntry} from "./tag/RegistryEntry.ts";
import {IllegalStateError} from "../type/errors.ts";
import {WrapperMap} from "../utils/collection/WrapperMap.ts";

export class Registry<T> implements IndexedIterable<T> {
    public static registerReference<T>(registry: Registry<T>, key: RegistryKey<T>, entry: T): RegistryEntry<T> {
        return registry.add(key, entry);
    }

    public static registerReferenceById<T>(registry: Registry<T>, id: Identifier, entry: T): RegistryEntry<T> {
        return this.registerReference(registry, RegistryKey.of(registry.key, id), entry);
    }

    public static byIdWithTags<T>(registry: Registry<T>, id: Identifier, entry: T, ...tags: TagKey<T>[]): RegistryEntry<T> {
        return registry.add(RegistryKey.of(registry.key, id), entry, ...tags);
    }

    private static getValue<T>(entry: RegistryEntry<T> | null): T | null {
        return entry !== null ? entry.getValue() : null;
    }

    public readonly key: RegistryKey<T>;

    private readonly indexToEntry: RegistryEntry<T>[];
    private readonly entryToIndex: Map<RegistryEntry<T>, number>;
    private readonly idToEntry: HashMap<Identifier, RegistryEntry<T>>;
    private readonly keyToEntry: Map<RegistryKey<T>, RegistryEntry<T>>;
    private readonly valueToEntry: Map<T, RegistryEntry<T>>;

    public constructor(key: RegistryKey<Registry<T>>) {
        this.key = key;
        this.indexToEntry = [];
        this.entryToIndex = new Map();
        this.idToEntry = new WrapperMap();
        this.keyToEntry = new Map();
        this.valueToEntry = new Map();
    }

    private assertNotFrozen() {
        if (Object.isFrozen(this)) {
            throw new IllegalStateError('Registry is already frozen');
        }
    }

    public add(key: RegistryKey<T>, value: T, ...tags: TagKey<T>[]): RegistryEntry<T> {
        this.assertNotFrozen();

        if (this.idToEntry.has(key.getValue())) throw new Error(`ID is already registered: ${key.getValue()}`);
        if (this.valueToEntry.has(value)) throw new Error(`Value is already registered: ${value}`);

        const entry = new RegistryEntry(key, value);
        if (tags.length > 0) entry.setTags(tags);

        this.keyToEntry.set(key, entry);
        this.idToEntry.set(key.getValue(), entry);
        this.valueToEntry.set(value, entry);

        const index = this.indexToEntry.length;
        this.indexToEntry.push(entry);
        this.entryToIndex.set(entry, index);

        return entry;
    }

    /**
     * Get value's identifier.
     * */
    public getId(value: T): Identifier | null {
        const entry = this.valueToEntry.get(value);
        return entry !== undefined ? entry.getRegistryKey().getValue() : null;
    }

    /**
     * Get value's registry key.
     * */
    public getRegistryKey(value: T): RegistryKey<T> | null {
        return this.valueToEntry.get(value)?.getRegistryKey() ?? null;
    }

    /**
     * Get value's registry index(raw id)
     * */
    public getIndex(value: T): number {
        const entry = this.valueToEntry.get(value);
        if (!entry) return -1;
        return this.getEntryIndex(entry);
    }

    public getIndexOrThrow(value: T): number {
        const entry = this.valueToEntry.get(value);
        if (!entry) throw new ReferenceError(`No entry with ${value}`);

        const id = this.getEntryIndex(entry);
        if (id === -1) {
            throw new ReferenceError(`Can't find id for ${value}`);
        }
        return id;
    }

    public getEntryIndex(entry: RegistryEntry<T>): number {
        return this.entryToIndex.get(entry) ?? -1;
    }

    public getById(id: Identifier | null): T | null {
        if (!id) return null;
        return Registry.getValue(this.idToEntry.get(id) ?? null);
    }

    public getByIndex(index: number): T | null {
        const entry = this.getEntryByIndex(index);
        if (!entry) return null;
        return entry.getValue();
    }

    public getByIndexOrThrow(index: number): T {
        const entry = this.getEntryByIndex(index);
        if (!entry) throw new ReferenceError(`No value with id ${index}`);
        return entry.getValue();
    }

    public getEntryById(id: Identifier): RegistryEntry<T> | null {
        return this.idToEntry.get(id) ?? null;
    }

    public getEntryByValue(value: T): RegistryEntry<T> | null {
        return this.valueToEntry.get(value) ?? null;
    }

    public getEntryByKey(key: RegistryKey<T>): RegistryEntry<T> {
        return this.keyToEntry.get(key)!;
    }

    public getEntryByIndex(index: number): RegistryEntry<T> | null {
        return index >= 0 && index < this.indexToEntry.length ? this.indexToEntry[index] : null;
    }

    public size() {
        return this.keyToEntry.size;
    }

    public getIdSet(): Set<Identifier> {
        return new Set(this.idToEntry.keys());
    }

    public iterId(): IteratorObject<Identifier> {
        return this.idToEntry.keys();
    }

    public iterEntries(): IteratorObject<RegistryEntry<T>> {
        return this.idToEntry.values();
    }

    public groupByTag() {
        const group: Map<TagKey<any>, Set<RegistryEntry<T>>> = new Map();
        const newSet = () => new Set<RegistryEntry<T>>();

        for (const entry of this.indexToEntry) {
            for (const tag of entry.iterTags()) {
                const tags = group.getOrInsertComputed(tag, newSet);
                tags.add(entry);
            }
        }

        return group;
    }

    public [Symbol.iterator](): IteratorObject<T> {
        return this.valueToEntry.keys();
    }

    public toString(): string {
        return `Registry[${this.key},size=${this.size()}]`;
    }

    public getIndexedEntries(): IndexedIterable<RegistryEntry<T>> {
        return new Registry.IndexedEntry(this);
    }

    public checkBeforeFreeze() {
        if (Object.isFrozen(this)) return;

        const unbound = this.keyToEntry
            .entries()
            .filter(entry => !entry[1].hasKeyAndValue())
            .map(entry => entry[0].getValue())
            .toArray()
            .sort();
        if (unbound.length > 0) {
            throw new IllegalStateError(`Unbound values in registry ${this.key}:\n ${unbound}`);
        }
    }

    private static readonly IndexedEntry = class<T> implements IndexedIterable<RegistryEntry<T>> {
        private readonly inner: Registry<T>;

        public constructor(inner: Registry<T>) {
            this.inner = inner;
        }

        public getIndex(entry: RegistryEntry<T>): number {
            return this.inner.getEntryIndex(entry);
        }

        public getByIndex(index: number): RegistryEntry<T> | null {
            return this.inner.getEntryByIndex(index);
        }

        public getByIndexOrThrow(index: number): RegistryEntry<T> {
            const value = this.getByIndex(index);
            if (value === null) throw new ReferenceError(`No value with id ${index}`);
            return value
        }

        public getIndexOrThrow(entry: RegistryEntry<T>): number {
            const id = this.getIndex(entry);
            if (id === -1) {
                throw new ReferenceError(`Can't find id for ${entry.toString()}`);
            }
            return id;
        }

        public size() {
            return this.inner.size();
        }

        public [Symbol.iterator]() {
            return this.inner.entryToIndex.keys();
        }
    }
}
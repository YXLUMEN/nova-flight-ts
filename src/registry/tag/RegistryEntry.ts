import type {TagKey} from "./TagKey.ts";
import type {RegistryKey} from "../RegistryKey.ts";

export class RegistryEntry<T> {
    private readonly value: T | null;
    private tags: Set<TagKey<T>> | null = null;
    private registryKey: RegistryKey<T> | null;

    public constructor(registryKey: RegistryKey<T> | null, value: T | null = null) {
        this.registryKey = registryKey;
        this.value = value;
    }

    public getRegistryKey(): RegistryKey<T> {
        if (this.registryKey === null) {
            throw new Error("Registry key was not found");
        }
        return this.registryKey;
    }

    public getValue(): T {
        if (this.value === null) {
            throw new Error("Value was not found");
        }
        return this.value;
    }

    public isIn(tag: TagKey<T>): boolean {
        return this.tags === null ? false : this.tags.has(tag);
    }

    public setRegistryKey(registryKey: RegistryKey<T>): void {
        if (this.registryKey !== null && this.registryKey !== registryKey) {
            throw new Error(`Can't change holder key: existing=${this.registryKey} new=${registryKey}`);
        }
        this.registryKey = registryKey;
    }

    public match(entry: RegistryEntry<T>) {
        return entry.matchKey(this.getRegistryKey());
    }

    public matchKey(key: RegistryKey<T>): boolean {
        return this.getRegistryKey() === key;
    }

    public setTags(tags: Iterable<TagKey<T>>): void {
        this.tags = new Set(tags);
    }

    public iterTags() {
        return this.tags === null ? [] : this.tags.values();
    }

    public hasKeyAndValue(): boolean {
        return this.registryKey !== null && this.value !== null;
    }

    public toString() {
        return this.registryKey === null ? 'unregistered' : this.registryKey.getValue().toString();
    }
}
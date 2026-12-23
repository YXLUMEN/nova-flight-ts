import type {Consumer, Predicate, Return, Supplier} from "../type/types.ts";
import type {Comparable} from "../type/Comparable.ts";
import {hashObject} from "./hash.ts";

export class Optional<T> implements Comparable {
    private static readonly EMPTY = Object.freeze(new Optional(null)) as Optional<null>;
    private readonly value: T;

    public static empty<T>() {
        return this.EMPTY as Optional<T>;
    }

    private constructor(value: T) {
        this.value = value;
    }

    public static of<T>(value: T): Optional<T> {
        if (value == null) {
            throw new Error(`Optional cannot be a null or undefined`);
        }
        return new Optional(value);
    }

    public static ofNullable<T>(value: T | null | undefined): Optional<T> {
        return value == null ? this.EMPTY as Optional<T> : new Optional<T>(value);
    }

    public get(): T {
        if (this.value === null) {
            throw new ReferenceError("No value present");
        }

        return this.value;
    }

    public isPresent(): boolean {
        return this.value !== null;
    }

    public isEmpty(): boolean {
        return this.value === null;
    }

    public ifPresent(action: Consumer<T>): void {
        if (this.value !== null) {
            action(this.value);
        }
    }

    public whenPresent(action: Consumer<T>): this {
        if (this.value !== null) {
            action(this.value);
        }
        return this;
    }

    public ifPresentOrElse(action: Consumer<T>, emptyAction: CallableFunction): void {
        if (this.value !== null) {
            action(this.value);
        } else {
            emptyAction();
        }
    }

    public filter(predicate: Predicate<T>): Optional<T> {
        if (this.isEmpty()) return this;
        return predicate(this.value) ? this : Optional.empty();
    }

    public map<U>(mapper: Return<T, U>): Optional<U> {
        return this.isEmpty() ? Optional.empty() : Optional.ofNullable(mapper(this.value));
    }

    public flatMap<U>(mapper: Return<T, Optional<U>>): Optional<U> {
        return this.isEmpty() ? Optional.empty() : mapper(this.value);
    }

    public or(supplier: Supplier<Optional<T>>): Optional<T> {
        return this.isPresent() ? this : supplier();
    }

    public orElse(other: T) {
        return this.value !== null ? this.value : other;
    }

    public orElseGet(supplier: Supplier<T>): T {
        return this.value !== null ? this.value : supplier();
    }

    public getOrNull() {
        return this.value ?? null;
    }

    public hashCode(): number {
        return hashObject(this.value);
    }

    public equals(other: unknown): boolean {
        if (other === this) return true;
        return other instanceof Optional ? this.value === other.value : false;
    }
}
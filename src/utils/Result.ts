import type {Consumer, Return} from "../type/types.ts";
import {Optional} from "./Optional.ts";

export abstract class Result<T, E> {
    public static ok<T, E>(value: T): Result<T, E> {
        return new Ok(value);
    }

    public static err<T, E>(error: E): Result<T, E> {
        return new Err(error);
    }

    public static mapErr(err: unknown): Error {
        return Error.isError(err) ? err : new Error('Unknown error occur', {cause: err});
    }

    public static wrapInput<T>(input: T | Error): Result<T, Error> {
        return Error.isError(input) ? Result.err(input) : Result.ok(input);
    }

    public abstract isOk(): this is Ok<T, never>;

    public abstract isErr(): this is Err<never, E>;

    public abstract unwrap(): T;

    public abstract unwrapErr(): E;

    public abstract unwrapOr(defaultValue: T): T;

    public abstract unwrapOrElse(func: Return<E, T>): T;

    public abstract map<U>(func: Return<T, U>): Result<U, E>;

    public abstract mapErr<F>(func: Return<E, F>): Result<T, F>;

    public abstract and<U>(res: Result<U, E>): Result<U, E>;

    public abstract andThen<U>(func: Return<T, Result<U, E>>): Result<U, E>;

    public abstract or<F>(res: Result<T, F>): Result<T, F>;

    public abstract orElse<F>(func: Return<E, Result<T, F>>): Result<T, F>;

    public abstract inspect(consume: Consumer<T>): this;

    public abstract inspectErr(consume: Consumer<E>): this;

    public any(consume: Consumer<boolean>): this {
        consume(this.isOk());
        return this;
    }

    public abstract ok(): Optional<T>;

    public abstract toString(): string;

    public abstract equals(other: unknown): boolean;
}

class Ok<T, E> extends Result<T, E> {
    private readonly value: T;

    public constructor(value: T) {
        super();
        this.value = value;
    }

    public override isOk(): this is Ok<T, never> {
        return true;
    }

    public override isErr(): this is Err<never, E> {
        return false;
    }

    public override unwrap(): T {
        return this.value;
    }

    public override unwrapErr(): E {
        throw new Error('Result is Ok');
    }

    public override unwrapOr(): T {
        return this.value;
    }

    public override unwrapOrElse(): T {
        return this.value;
    }

    public override map<U>(func: Return<T, U>): Result<U, E> {
        return new Ok(func(this.value));
    }

    public override mapErr<F>(): Result<T, F> {
        return this as any;
    }

    public override and<U>(res: Result<U, E>): Result<U, E> {
        return res;
    }

    public override andThen<U>(func: Return<T, Result<U, E>>): Result<U, E> {
        return func(this.value);
    }

    public override or<F>(): Result<T, F> {
        return this as any;
    }

    public override orElse<F>(): Result<T, F> {
        return this as any;
    }

    public override inspect(consume: Consumer<T>): this {
        consume(this.value);
        return this;
    }

    public override inspectErr(): this {
        return this;
    }

    public override ok(): Optional<T> {
        return Optional.of(this.value);
    }

    public override valueOf(): T {
        return this.value;
    }

    public override toString(): string {
        return `Ok(${this.value})`;
    }

    public override equals(other: unknown): boolean {
        if (other === this) return true;
        return other instanceof Ok
            ? this.value === other.value
            : false;
    }
}

class Err<T, E> extends Result<T, E> {
    private readonly error: E;

    public constructor(err: E) {
        super();
        this.error = err;
    }

    public override isOk(): this is Ok<T, never> {
        return false;
    }

    public override isErr(): this is Err<never, E> {
        return true;
    }

    public override unwrap(): T {
        throw new Error('Panic because a unprocessed error', {cause: this.error});
    }

    public override unwrapErr(): E {
        return this.error;
    }

    public override unwrapOr(defaultValue: T): T {
        return defaultValue;
    }

    public override unwrapOrElse(func: Return<E, T>): T {
        return func(this.error);
    }

    public override map<U>(): Result<U, E> {
        return this as any;
    }

    public override mapErr<F>(func: Return<E, F>): Result<T, F> {
        return new Err(func(this.error));
    }

    public override and<U>(): Result<U, E> {
        return this as any;
    }

    public override andThen<U>(): Result<U, E> {
        return this as any;
    }

    public override or<F>(res: Result<T, F>): Result<T, F> {
        return res;
    }

    public override orElse<F>(func: Return<E, Result<T, F>>): Result<T, F> {
        return func(this.error);
    }

    public override inspect(): this {
        return this;
    }

    public override inspectErr(consume: Consumer<E>): this {
        consume(this.error);
        return this;
    }

    public override ok(): Optional<T> {
        return Optional.empty();
    }

    public override valueOf(): E {
        return this.error;
    }

    public override toString(): string {
        return `Err(${this.error})`;
    }

    public override equals(other: unknown): boolean {
        if (other === this) return true;
        return other instanceof Err
            ? this.error === other.error
            : false;
    }
}
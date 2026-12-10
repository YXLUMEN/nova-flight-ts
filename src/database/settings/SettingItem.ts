import type {Consumer, Predicate} from "../../type/types.ts";
import type {Identifier} from "../../registry/Identifier.ts";
import type {TranslatableText} from "../../i18n/TranslatableText.ts";
import type {Options} from "./Options.ts";
import {Result} from "../../utils/Result.ts";
import {IllegalArgumentError} from "../../type/errors.ts";

export class SettingItem<T> {
    private static readonly SELF = (v: any) => v;

    public readonly id: Identifier;
    public readonly name: TranslatableText;

    public options: Options = null!;

    private readonly listeners = new Set<ChangeListener<T>>();
    protected readonly validate: Predicate<T>;
    protected readonly mapper: SettingMapper<T>;
    protected readonly defaultValue: T;
    protected changes: T[] | null = null;
    protected value: T;

    public constructor(
        id: Identifier,
        name: TranslatableText,
        defaultValue: T,
        validate: Predicate<T>,
        mapper: SettingMapper<T> = SettingItem.SELF,
    ) {
        if (!validate(defaultValue)) {
            throw new Error(`Default value "${defaultValue}" is invalidate`);
        }

        this.id = id;
        this.name = name;
        this.defaultValue = defaultValue;
        this.value = defaultValue;
        this.validate = validate;
        this.mapper = mapper;
    }

    public get(): T {
        return this.value;
    }

    public default(): T {
        return this.defaultValue;
    }

    /** 同步设置并通知所有订阅者 */
    public set(value: T): Result<T, Error> {
        if (value === this.value) return Result.ok(this.value);
        if (!this.validate(value)) {
            return Result.err(new IllegalArgumentError(`Set a invalidate value "${value}"`));
        }

        const prev = this.value;
        const mapped = this.mapper(value, prev, this.validate);
        this.value = mapped;

        this.options.scheduleSave();
        this.announce(mapped, prev);
        return Result.ok(this.value);
    }

    public reset(): Result<T, Error> {
        return this.set(this.defaultValue);
    }

    /** 不触发写入 */
    public restore(value: T): Result<T, Error> {
        if (value === this.value) return Result.ok(this.value);
        if (!this.validate(value)) {
            return Result.err(new IllegalArgumentError(`Invalidate value get "${value} at "${this.id}" when restore`));
        }

        const prev = this.value;
        const mapped = this.mapper(value, prev, this.validate);
        this.value = mapped;
        this.announce(mapped, prev);
        return Result.ok(this.value);
    }

    public onChange(listener: ChangeListener<T>): Consumer<void> {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    public temp(value: T):Result<Consumer<void>, Error> {
        const changes = this.changes ??= [];
        const prev = this.value;
        const result = this.restore(value);
        if (result.isErr()) return result;

        changes.push(prev);

        let consumed = false;
        return Result.ok(() => {
            if (consumed) return;
            consumed = true;
            if (changes.length === 0) return;
            this.restore(changes.pop()!);
        });
    }

    private announce(value: T, prev: T): void {
        for (const onChange of this.listeners) {
            try {
                onChange(value, prev);
            } catch (err) {
                console.error(err);
            }
        }
    }
}

type ChangeListener<T> = (value: T, previous: T) => void;

export type SettingMapper<T> = (value: T, prev: Readonly<T>, validate: Predicate<T>) => T;
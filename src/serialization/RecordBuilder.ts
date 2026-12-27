import type {NbtElement} from "../nbt/element/NbtElement.ts";
import {DataResult} from "./DataResult.ts";
import {NbtCompound} from "../nbt/element/NbtCompound.ts";
import {NbtString} from "../nbt/element/NbtString.ts";
import {NbtEnd} from "../nbt/element/NbtEnd.ts";

export class RecordBuilder {
    private static readonly NOT_STRING: DataResult<NbtCompound> = DataResult.err('not string type');

    private builder = DataResult.ok(new NbtCompound());

    public add(key: DataResult<NbtElement>, value: DataResult<NbtElement>) {
        this.builder = key.flatMap(val => {
            return this.builder.flatMap(prefix => this.addValue(val, value, prefix));
        });
        return this;
    }

    public addStr(key: string, value: DataResult<NbtElement>) {
        this.builder = this.builder.flatMap(prefix => {
            return value.map(val => prefix.set(key, val));
        });
        return this;
    }

    public build(prefix: NbtElement): DataResult<NbtElement> {
        return this.builder.flatMap(b => this.innerBuild(b, prefix));
    }

    private innerBuild(builder: NbtCompound, prefix: NbtElement): DataResult<NbtElement> {
        if (prefix == null || prefix === NbtEnd.INSTANCE) {
            return DataResult.ok(builder);
        }
        if (!(prefix instanceof NbtCompound)) {
            return DataResult.err(() => `merging called with not a map: ${prefix}`, prefix);
        }

        const result = prefix.copy();
        for (const [k, v] of builder.iter()) {
            result.set(k, v);
        }
        return DataResult.ok(result);
    }

    private addValue(key: NbtElement, value: DataResult<NbtElement>, prefix: NbtCompound): DataResult<NbtCompound> {
        return key instanceof NbtString
            ? value.map(val => prefix.set(key.value, val))
            : RecordBuilder.NOT_STRING;
    }
}
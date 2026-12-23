import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {NbtElement} from "./NbtElement.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {Codec} from "../../serialization/Codec.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import type {MapLike} from "../../serialization/MapLike.ts";
import {isNbtNumber, type NbtType, NbtTypeId} from "../NbtType.ts";
import {MAX_I16, MAX_I32, MAX_I8, MIN_I16, MIN_I32, MIN_I8} from "../../utils/math/numeric.ts";
import {NbtInt8} from "./NbtInt8.ts";
import {NbtInt16} from "./NbtInt16.ts";
import {NbtInt32} from "./NbtInt32.ts";
import {NbtFloat} from "./NbtFloat.ts";
import {NbtDouble} from "./NbtDouble.ts";
import {NbtUint32} from "./NbtUint32.ts";
import {NbtString} from "./NbtString.ts";
import {NbtInt8Array} from "./NbtInt8Array.ts";
import {NbtStringArray} from "./NbtStringArray.ts";
import {NbtInt16Array} from "./NbtInt16Array.ts";
import {NbtInt32Array} from "./NbtInt32Array.ts";
import {NbtFloatArray} from "./NbtFloatArray.ts";
import {NbtDoubleArray} from "./NbtDoubleArray.ts";
import {NbtUint8Array} from "./NbtUint8Array.ts";
import {NbtUint32Array} from "./NbtUint32Array.ts";
import {NbtCompoundArray} from "./NbtCompoundArray.ts";
import {NbtTypes} from "../NbtTypes.ts";
import {NbtSerialization} from "../NbtSerialization.ts";
import {Optional} from "../../utils/Optional.ts";
import {ErrorResult, SuccessResult} from "../../serialization/DataResult.ts";
import {Log} from "../../utils/Log.ts";

export class NbtCompound implements NbtElement, MapLike<string, NbtElement> {
    public static readonly MAGIC = 0x6E627430;
    public static readonly VERSION = 8;
    public static readonly TYPE = new class implements NbtType<NbtCompound> {
        public read(reader: BinaryReader, accounter: NbtAccounter): NbtCompound {
            accounter.pushStack();
            try {
                return this.readCompound(reader, accounter);
            } finally {
                accounter.popStack();
            }
        }

        private readCompound(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(64); // compound object + map

            const compound = new NbtCompound();
            while (true) {
                const type = reader.readInt8();
                if (type === 0) break;

                const key = reader.readString();
                accounter.accountKey(key);

                const nbt = NbtTypes.getTypeByIndex(type).read(reader, accounter);
                compound.set(key, nbt);
            }
            return compound;
        }
    };

    private readonly entries: Map<string, NbtElement>;

    public constructor(map?: Map<string, NbtElement>) {
        this.entries = map ?? new Map();
    }

    public store<T>(key: string, codec: Codec<T>, value: T) {
        const result = codec.encode(value);
        if (result instanceof SuccessResult) {
            this.set(key, result.value);
            return;
        }
        if (result instanceof ErrorResult) {
            Log.error(result.message());
            result.partial.ifPresent(v => this.set(key, v));
            return;
        }
        throw new Error('MatchException');
    }

    public set(key: string, nbt: NbtElement): this {
        this.entries.set(key, nbt);
        return this;
    }

    public setInt8(key: string, value: number): this {
        console.assert(Number.isInteger(value) && value >= MIN_I8 && value <= MAX_I8, "Int8 out of range");
        this.entries.set(key, NbtInt8.of(value));
        return this;
    }

    public setInt16(key: string, value: number): this {
        console.assert(Number.isInteger(value) && value >= MIN_I16 && value <= MAX_I16, "Int16 out of range");
        this.entries.set(key, NbtInt16.of(value));
        return this;
    }

    public setInt32(key: string, value: number): this {
        console.assert(Number.isInteger(value) && value >= MIN_I32 && value <= MAX_I32, "Int32 out of range");
        this.entries.set(key, NbtInt32.of(value));
        return this;
    }

    public setFloat(key: string, value: number): this {
        console.assert(Number.isFinite(value), "Float must be finite");
        this.entries.set(key, NbtFloat.of(value));
        return this;
    }

    public setDouble(key: string, value: number): this {
        console.assert(Number.isFinite(value), "Double must be finite");
        this.entries.set(key, NbtDouble.of(value));
        return this;
    }

    public setUint32(key: string, value: number): this {
        console.assert(Number.isInteger(value) && value >= 0 && value <= 0xFFFFFFFF,
            `[NBT] ${key} expected uint32 (0 ~ ${0xFFFFFFFF}), got ${value}`);
        this.entries.set(key, NbtUint32.of(value));
        return this;
    }

    public setString(key: string, value: string): this {
        this.entries.set(key, NbtString.of(value));
        return this;
    }

    public setBoolean(key: string, value: boolean): this {
        this.entries.set(key, NbtInt8.bool(value));
        return this;
    }

    public setInt8Array(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtInt8Array.create(value));
        return this;
    }

    public setInt16Array(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtInt16Array.create(value));
        return this;
    }

    public setInt32Array(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtInt32Array.create(value));
        return this;
    }

    public setFloatArray(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtFloatArray.create(value));
        return this;
    }

    public setDoubleArray(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtDoubleArray.create(value));
        return this;
    }

    public setUint8Array(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtUint8Array.create(value));
        return this;
    }

    public setUint32Array(key: string, value: Iterable<number>): this {
        this.entries.set(key, NbtUint32Array.create(value));
        return this;
    }

    public setStringArray(key: string, value: string[]): this {
        this.entries.set(key, new NbtStringArray(value));
        return this;
    }

    public setCompound(key: string, value: NbtCompound): this {
        this.entries.set(key, value);
        return this;
    }

    public setCompoundArray(key: string, value: NbtCompound[]) {
        this.entries.set(key, new NbtCompoundArray(value));
        return this;
    }

    public read<T>(key: string, codec: Codec<T>): Optional<T> {
        const value = this.entries.get(key);
        if (!value) return Optional.empty();

        const result = codec.decode(value);
        if (result instanceof SuccessResult) {
            return Optional.of(result.value);
        }
        if (result instanceof ErrorResult) {
            Log.error(result.message());
            return result.partial;
        }
        throw new Error('MatchException');
    }

    public readSelf<T>(codec: Codec<T>): Optional<T> {
        const result = codec.decode(this);
        if (result instanceof SuccessResult) {
            return Optional.of(result.value);
        }
        if (result instanceof ErrorResult) {
            Log.error(result.message());
            return result.partial;
        }
        throw new Error('MatchException');
    }

    public get(key: string): NbtElement | undefined {
        return this.entries.get(key);
    }

    public getKeyType(key: string): NbtTypeId {
        const v = this.entries.get(key);
        return v === undefined ? NbtTypeId.End : v.type();
    }

    public has(key: string): boolean {
        return this.entries.has(key);
    }

    public contains(key: string, type: NbtTypeId): boolean {
        const i = this.getKeyType(key);
        if (i === type) return true;
        return type !== NbtTypeId.Number ? false : i >= NbtTypeId.Int8 && i <= NbtTypeId.Uint32;
    }

    public getInt8(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtInt8;
        return v && v.type() === NbtTypeId.Int8 ? v.value : d;
    }

    public getInt16(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtInt16;
        return v && v.type() === NbtTypeId.Int16 ? v.value : d;
    }

    public getInt32(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtInt32;
        return v && v.type() === NbtTypeId.Int32 ? v.value : d;
    }

    public getFloat(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtFloat;
        return v && v.type() === NbtTypeId.Float ? v.value : d;
    }

    public getDouble(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtDouble;
        return v && v.type() === NbtTypeId.Double ? v.value : d;
    }

    public getUint32(key: string, d = 0): number {
        const v = this.entries.get(key) as NbtUint32;
        return v && v.type() === NbtTypeId.Uint32 ? v.value : d;
    }

    public getNumber(key: string, d = 0): number {
        const v = this.entries.get(key);
        return v && isNbtNumber(v) ? v.value : d;
    }

    public getString(key: string, d = ''): string {
        const v = this.entries.get(key) as NbtString;
        return v && v.type() === NbtTypeId.String ? v.value : d;
    }

    public getBoolean(key: string, d: number = 0): boolean {
        return this.getInt8(key, d) !== 0;
    }

    public getInt8Array(key: string): Int8Array | null {
        const v = this.entries.get(key) as NbtInt8Array;
        return v && v.type() === NbtTypeId.Int8Array ? v.elements : null;
    }

    public getInt16Array(key: string): Int16Array | null {
        const v = this.entries.get(key) as NbtInt16Array;
        return v && v.type() === NbtTypeId.Int16Array ? v.elements : null;
    }

    public getInt32Array(key: string): Int32Array | null {
        const v = this.entries.get(key) as NbtInt32Array;
        return v && v.type() === NbtTypeId.Int32Array ? v.elements : null;
    }

    public getFloatArray(key: string): Float32Array | null {
        const v = this.entries.get(key) as NbtFloatArray;
        return v && v.type() === NbtTypeId.FloatArray ? v.elements : null;
    }

    public getDoubleArray(key: string): Float64Array | null {
        const v = this.entries.get(key) as NbtDoubleArray;
        return v && v.type() === NbtTypeId.DoubleArray ? v.elements : null;
    }

    public getUint8Array(key: string): Uint8Array | null {
        const v = this.entries.get(key) as NbtUint8Array;
        return v && v.type() === NbtTypeId.Uint8Array ? v.elements : null;
    }

    public getUint32Array(key: string): Uint32Array | null {
        const v = this.entries.get(key) as NbtUint32Array;
        return v && v.type() === NbtTypeId.Uint32Array ? v.elements : null;
    }

    public getStringArray(key: string): string[] | null {
        const v = this.entries.get(key) as NbtStringArray;
        return v && v.type() === NbtTypeId.StringArray ? v.elements : null;
    }

    public getCompound(key: string): NbtCompound | null {
        const v = this.entries.get(key) as NbtCompound;
        return v && v.type() === NbtTypeId.Compound ? v : null;
    }

    public getCompoundArray(key: string): NbtCompound[] | null {
        const v = this.entries.get(key) as NbtCompoundArray;
        return v && v.type() === NbtTypeId.CompoundArray ? v.elements : null;
    }

    public remove(key: string): this {
        this.entries.delete(key);
        return this;
    }

    public removes(...keys: string[]): this {
        for (const key of keys) {
            this.entries.delete(key);
        }
        return this;
    }

    public delete(key: string): boolean {
        return this.entries.delete(key);
    }

    public clear(): this {
        this.entries.clear();
        return this;
    }

    public isEmpty(): boolean {
        return this.entries.size === 0;
    }

    public iter(): IteratorObject<[string, NbtElement]> {
        return this.entries.entries();
    }

    public iterKeys(): IteratorObject<string> {
        return this.entries.keys();
    }

    public [Symbol.iterator](): Iterator<[string, NbtElement]> {
        return this.entries.entries();
    }

    public size(): number {
        return this.entries.size;
    }

    public copy(): NbtCompound {
        return new NbtCompound(new Map(this.entries));
    }

    public clone(): NbtCompound {
        const map = new Map<string, NbtElement>();
        for (const entry of this.entries) {
            map.set(entry[0], entry[1].clone());
        }
        return new NbtCompound(map);
    }

    public type(): NbtTypeId {
        return NbtTypeId.Compound;
    }

    public write(writer: BinaryWriter) {
        for (const [key, element] of this.entries) {
            const type = element.type();
            writer.writeInt8(type);
            if (type === 0) continue;

            writer.writeString(key);
            element.write(writer);
        }
        writer.writeInt8(0);
    }

    public toSNBT(pretty?: boolean, color?: boolean) {
        return NbtSerialization.toSNbt(this, pretty, undefined, color);
    }

    public toString(): string {
        return `NbtCompound[${this.entries.size}]`;
    }
}

import type {NbtNumber} from "./NbtElement.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {NumericType, saturationTo} from "../../utils/math/numeric.ts";

export class NbtInt8 implements NbtNumber {
    public static readonly TYPE: NbtType<NbtInt8> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(33);
            return NbtInt8.of(reader.readInt8());
        }
    };

    private static readonly cache: NbtInt8[] = Array.from(
        {length: 256},
        (_, i) => Object.freeze(new NbtInt8(i - 128))
    );

    public static of(value: number): NbtInt8 {
        return NbtInt8.cache[128 + saturationTo(value, NumericType.INT8)];
    }

    public static bool(bl: boolean): NbtInt8 {
        return bl ? NbtInt8.cache[129] : NbtInt8.cache[128];
    }

    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.Int8;
    }

    public write(writer: BinaryWriter): void {
        writer.writeInt8(this.value);
    }

    public clone(): NbtInt8 {
        return this;
    }

    public toSNBT(): string {
        return `${this.value}b`;
    }

    public toString(): string {
        return `NbtInt8[${this.value}]`;
    }

    public [Symbol.toPrimitive]() {
        return this.value;
    }
}
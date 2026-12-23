import type {NbtNumber} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {NumericType, saturationTo} from "../../utils/math/numeric.ts";

export class NbtInt16 implements NbtNumber {
    public static readonly TYPE: NbtType<NbtInt16> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(34);
            return NbtInt16.of(reader.readInt16());
        }
    };

    public static of(value: number): NbtInt16 {
        return new NbtInt16(saturationTo(value, NumericType.INT16));
    }

    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.Int16;
    }

    public write(writer: BinaryWriter): void {
        writer.writeInt16(this.value);
    }

    public clone(): NbtInt16 {
        return this;
    }

    public toSNBT(): string {
        return `${this.value}s`;
    }

    public toString(): string {
        return `NbtInt16[${this.value}]`;
    }

    public [Symbol.toPrimitive](): number {
        return this.value;
    }
}
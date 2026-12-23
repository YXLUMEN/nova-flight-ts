import type {NbtNumber} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {NumericType, saturationTo} from "../../utils/math/numeric.ts";

export class NbtInt32 implements NbtNumber {
    public static readonly TYPE: NbtType<NbtInt32> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(36);
            return NbtInt32.of(reader.readInt32());
        }
    };

    public static of(value: number): NbtInt32 {
        return new NbtInt32(saturationTo(value, NumericType.INT32));
    }

    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.Int32;
    }

    public write(writer: BinaryWriter): void {
        writer.writeInt32(this.value);
    }

    public clone(): NbtInt32 {
        return this;
    }

    public toSNBT(): string {
        return `${this.value}i`;
    }

    public toString(): string {
        return `NbtInt32[${this.value}]`;
    }

    public [Symbol.toPrimitive](): number {
        return this.value;
    }
}
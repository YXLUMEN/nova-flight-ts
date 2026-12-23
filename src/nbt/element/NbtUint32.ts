import type {NbtNumber} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {NumericType, saturationTo} from "../../utils/math/numeric.ts";

export class NbtUint32 implements NbtNumber {
    public static readonly TYPE: NbtType<NbtUint32> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(36);
            return NbtUint32.of(reader.readUint32());
        }
    };

    public static of(value: number): NbtUint32 {
        return new NbtUint32(saturationTo(value, NumericType.UINT32));
    }

    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.Uint32;
    }

    public write(writer: BinaryWriter): void {
        writer.writeUint32(this.value);
    }

    public clone(): NbtUint32 {
        return this;
    }

    public toSNBT(): string {
        return `${this.value}u`;
    }

    public toString(): string {
        return `NbtUint32[${this.value}]`;
    }

    public [Symbol.toPrimitive](): number {
        return this.value;
    }
}
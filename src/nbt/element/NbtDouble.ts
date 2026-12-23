import type {NbtNumber} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtDouble implements NbtNumber {
    public static readonly TYPE: NbtType<NbtDouble> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(40);
            return NbtDouble.of(reader.readDouble());
        }
    };
    public static readonly ZERO = new NbtDouble(0);

    public static of(value: number): NbtDouble {
        return value === 0.0 ? this.ZERO : new NbtDouble(value);
    }

    public readonly value: number;

    private constructor(value: number) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.Double;
    }

    public write(writer: BinaryWriter): void {
        writer.writeDouble(this.value);
    }

    public clone(): NbtDouble {
        return this;
    }

    public toSNBT(): string {
        return `${this.value}d`;
    }

    public toString(): string {
        return `NbtDouble[${this.value}]`;
    }

    public [Symbol.toPrimitive](): number {
        return this.value;
    }
}
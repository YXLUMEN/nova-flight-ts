import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {NbtElement} from "./NbtElement.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";

export class NbtString implements NbtElement {
    public static readonly TYPE: NbtType<NbtString> = {
        read(reader: BinaryReader) {
            return NbtString.of(reader.readString());
        }
    };
    public static readonly EMPTY = new NbtString('');

    public static of(value: string): NbtString {
        return value.length === 0 ? this.EMPTY : new NbtString(value);
    }

    public readonly value: string;

    private constructor(value: string) {
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.String;
    }

    public write(writer: BinaryWriter): void {
        writer.writeString(this.value);
    }

    public copy(): NbtString {
        return this;
    }

    public toSNBT(): string {
        const escaped = this.value
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');
        return `"${escaped}"`
    }

    public [Symbol.toPrimitive](): string {
        return this.value;
    }
}
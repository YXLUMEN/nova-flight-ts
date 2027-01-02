import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {NbtElement} from "./NbtElement.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {MAX_U16} from "../../utils/math/numeric.ts";

export class NbtString implements NbtElement {
    public static readonly TYPE: NbtType<NbtString> = {
        read(reader: BinaryReader, accounter: NbtAccounter) {
            accounter.account(48); // object + string header

            const value = reader.readString();
            accounter.accountPer(2, value.length);
            return NbtString.of(value);
        }
    };
    public static readonly EMPTY = new NbtString('');

    public static of(value: string): NbtString {
        return value.length === 0 ? this.EMPTY : new NbtString(value);
    }

    public readonly value: string;

    protected constructor(value: string) {
        if (value.length > MAX_U16) throw new RangeError('String len mustn\'t greater than 65535');
        this.value = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.String;
    }

    public write(writer: BinaryWriter): void {
        writer.writeString(this.value);
    }

    public clone(): NbtString {
        return this;
    }

    public toSNBT(): string {
        const escaped = this.value
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"');
        return `"${escaped}"`;
    }

    public toString(): string {
        return `NbtString[${this.value.substring(0, 16)}]`;
    }

    public [Symbol.toPrimitive](): string {
        return this.value;
    }
}
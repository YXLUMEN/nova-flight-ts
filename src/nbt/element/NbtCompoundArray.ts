import type {NbtArray} from "./NbtElement.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";
import {NbtCompound} from "./NbtCompound.ts";

export class NbtCompoundArray implements NbtArray<NbtCompound> {
    public static readonly TYPE: NbtType<NbtCompoundArray> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtCompoundArray {
            accounter.account(64); // array header

            const len = reader.readVarUint();
            accounter.accountPer(32, len); // slots

            const array: NbtCompound[] = new Array(len).fill(null);
            for (let i = 0; i < len; i++) {
                array[i] = NbtCompound.TYPE.read(reader, accounter);
            }
            return new NbtCompoundArray(array);
        }
    };

    public readonly elements: NbtCompound[];

    public constructor(value: NbtCompound[]) {
        this.elements = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.CompoundArray;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const compound of this.elements) {
            compound.write(writer);
        }
    }

    public clone(): NbtCompoundArray {
        const array = this.elements.map(compound => compound.clone());
        return new NbtCompoundArray(array);
    }

    public toSNBT(pretty?: boolean, color?: boolean): string {
        const listItems = this.elements
            .map(comp => comp.toSNBT(pretty, color))
            .join(',');
        return `[${listItems}]`;
    }

    public toString(): string {
        return `NbtCompoundArray[${this.elements.length}]`;
    }
}

import type {NbtArray} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtDoubleArray implements NbtArray<number> {
    public static readonly TYPE: NbtType<NbtDoubleArray> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtDoubleArray {
            accounter.account(64); // array header

            const len = reader.readVarUint();
            accounter.accountPer(8, len);

            const array = new Float64Array(len);
            for (let i = 0; i < len; i++) {
                array[i] = reader.readDouble();
            }
            return new NbtDoubleArray(array);
        }
    };

    public readonly elements: Float64Array;

    public constructor(value: Float64Array) {
        this.elements = value;
    }

    public static create(array: Iterable<number>) {
        return new NbtDoubleArray(new Float64Array(array));
    }

    public type(): NbtTypeId {
        return NbtTypeId.DoubleArray;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const num of this.elements) {
            writer.writeDouble(num);
        }
    }

    public clone(): NbtDoubleArray {
        const array = new Float64Array(this.elements);
        return new NbtDoubleArray(array);
    }

    public toSNBT(): string {
        return `[D;${this.elements.join(',')}]`;
    }

    public toString(): string {
        return `NbtDoubleArray[${this.elements.length}]`;
    }
}
import type {NbtArray} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtFloatArray implements NbtArray<number> {
    public static readonly TYPE: NbtType<NbtFloatArray> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtFloatArray {
            accounter.account(64);

            const len = reader.readVarUint();
            accounter.accountPer(4, len);

            const array = new Float32Array(len);
            for (let i = 0; i < len; i++) {
                array[i] = reader.readFloat();
            }
            return new NbtFloatArray(array);
        }
    };

    public readonly elements: Float32Array;

    public constructor(value: Float32Array) {
        this.elements = value;
    }

    public static create(list: Iterable<number>) {
        return new NbtFloatArray(new Float32Array(list));
    }

    public type(): NbtTypeId {
        return NbtTypeId.FloatArray;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const num of this.elements) {
            writer.writeFloat(num);
        }
    }

    public clone(): NbtFloatArray {
        const array = new Float32Array(this.elements);
        return new NbtFloatArray(array);
    }

    public toSNBT(): string {
        return `[F;${this.elements.join(',')}]`;
    }

    public toString(): string {
        return `NbtFloatArray[${this.elements.length}]`;
    }
}
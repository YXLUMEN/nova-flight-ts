import type {NbtArray} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtInt32Array implements NbtArray<number> {
    public static readonly TYPE: NbtType<NbtInt32Array> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtInt32Array {
            accounter.account(64);

            const len = reader.readVarUint();
            accounter.accountPer(4, len);

            const array = new Int32Array(len);
            for (let i = 0; i < len; i++) {
                array[i] = reader.readInt32();
            }
            return new NbtInt32Array(array);
        }
    };

    public readonly elements: Int32Array;

    public constructor(value: Int32Array) {
        this.elements = value;
    }

    public static create(list: Iterable<number>) {
        return new NbtInt32Array(new Int32Array(list));
    }

    public type(): NbtTypeId {
        return NbtTypeId.Int32Array;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const num of this.elements) {
            writer.writeInt32(num);
        }
    }

    public clone(): NbtInt32Array {
        return new NbtInt32Array(new Int32Array(this.elements));
    }

    public toString(): string {
        return `NbtInt32Array[${this.elements.length}]`;
    }

    public toSNBT(): string {
        return `[i;${this.elements.join(',')}]`;
    }
}
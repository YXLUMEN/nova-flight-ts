import type {NbtArray} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtUint32Array implements NbtArray<number> {
    public static readonly TYPE: NbtType<NbtUint32Array> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtUint32Array {
            accounter.account(64);

            const len = reader.readVarUint();
            accounter.accountPer(4, len);

            const array = new Uint32Array(len);
            for (let i = 0; i < len; i++) {
                array[i] = reader.readUint32();
            }
            return new NbtUint32Array(array);
        }
    };

    public readonly elements: Uint32Array;

    public constructor(value: Uint32Array) {
        this.elements = value;
    }

    public static create(list: Iterable<number>) {
        return new NbtUint32Array(new Uint32Array(list));
    }

    public type(): NbtTypeId {
        return NbtTypeId.Uint32Array;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const num of this.elements) {
            writer.writeUint32(num);
        }
    }

    public clone(): NbtUint32Array {
        return new NbtUint32Array(new Uint32Array(this.elements));
    }

    public toSNBT() {
        return `[I;${this.elements.join(",")}]`;
    }

    public toString(): string {
        return `NbtUint32Array[${this.elements.length}]`;
    }
}
import type {NbtArray} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtUint8Array implements NbtArray<number> {
    public static readonly TYPE: NbtType<NbtUint8Array> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtUint8Array {
            accounter.account(64);

            const len = reader.readVarUint();
            accounter.accountPer(1, len);

            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
                bytes[i] = reader.readUint8();
            }
            return new NbtUint8Array(bytes);
        }
    };

    public readonly elements: Uint8Array;

    public constructor(value: Uint8Array) {
        this.elements = value;
    }

    public static create(list: Iterable<number>) {
        return new NbtUint8Array(new Uint8Array(list));
    }

    public type(): NbtTypeId {
        return NbtTypeId.Uint8Array;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const num of this.elements) {
            writer.writeInt8(num);
        }
    }

    public clone(): NbtUint8Array {
        return new NbtUint8Array(new Uint8Array(this.elements));
    }

    public toSNBT(): string {
        return `[B;${this.elements.join(',')}]`;
    }

    public toString(): string {
        return `NbtUint8Array[${this.elements.length}]`;
    }
}

import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {NbtArray} from "./NbtElement.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtStringArray implements NbtArray<string> {
    public static readonly TYPE: NbtType<NbtStringArray> = {
        read(reader: BinaryReader, accounter: NbtAccounter): NbtStringArray {
            accounter.account(64);

            const len = reader.readVarUint();
            accounter.accountPer(32, len);

            const array: string[] = new Array(len).fill(null);
            for (let i = 0; i < len; i++) {
                accounter.account(16);
                const value = reader.readString();
                accounter.accountPer(2, value.length);
                array[i] = value;
            }
            return new NbtStringArray(array);
        }
    };

    public readonly elements: string[];

    public constructor(value: string[]) {
        this.elements = value;
    }

    public type(): NbtTypeId {
        return NbtTypeId.StringArray;
    }

    public write(writer: BinaryWriter): void {
        writer.writeVarUint(this.elements.length);
        for (const str of this.elements) {
            writer.writeString(str);
        }
    }

    public clone(): NbtStringArray {
        return new NbtStringArray(Array.from(this.elements));
    }

    public toSNBT(): string {
        const items = this.elements
            .map(s => {
                    const escaped = s
                        .replace(/\\/g, '\\\\')
                        .replace(/"/g, '\\"');
                    return `"${escaped}"`;
                }
            )
            .join(',');
        return `[${items}]`;
    }

    public toString(): string {
        return `NbtStringArray[${this.elements.length}]`;
    }
}
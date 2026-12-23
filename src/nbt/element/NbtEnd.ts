import type {NbtElement} from "./NbtElement.ts";
import {type NbtType, NbtTypeId} from "../NbtType.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {NbtAccounter} from "../NbtAccounter.ts";

export class NbtEnd implements NbtElement {
    public static readonly TYPE: NbtType<NbtEnd> = {
        read(_: BinaryReader, accounter: NbtAccounter): NbtEnd {
            accounter.account(32);
            return NbtEnd.INSTANCE;
        }
    };

    public static readonly INSTANCE = new NbtEnd();

    private constructor() {
    }

    public type(): NbtTypeId {
        return NbtTypeId.End;
    }

    public clone(): NbtEnd {
        return this;
    }

    public write() {
    }

    public toSNBT(): string {
        return '';
    }

    public toString(): string {
        return 'NbtEnd';
    }
}
import type {NbtArray, NbtElement, NbtNumber} from "./element/NbtElement.ts";
import type {BinaryReader} from "../serialization/BinaryReader.ts";
import type {NbtAccounter} from "./NbtAccounter.ts";

export interface NbtType<T extends NbtElement> {
    read(reader: BinaryReader, accounter: NbtAccounter): T;
}

export const enum NbtTypeId {
    End = 0,
    Int8 = 1,
    Int16 = 2,
    Int32 = 3,
    Float = 4,
    Double = 5,
    Uint32 = 6,
    String = 7,
    Compound = 8,
    Int8Array = 9,
    Int16Array = 10,
    Int32Array = 11,
    FloatArray = 12,
    DoubleArray = 13,
    Uint8Array = 14,
    Uint32Array = 15,
    StringArray = 16,
    CompoundArray = 17,
    Number = 99
}

export function isNbtNumber(element: NbtElement): element is NbtNumber {
    const type = element.type();
    return type >= NbtTypeId.Int8 && type <= NbtTypeId.Uint32;
}

export function isNbtArray<T>(element: NbtElement): element is NbtArray<T> {
    const type = element.type();
    return type >= NbtTypeId.Int8Array && type <= NbtTypeId.CompoundArray;
}
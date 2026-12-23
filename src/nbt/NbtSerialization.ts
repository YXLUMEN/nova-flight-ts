import {NbtCompound} from "./element/NbtCompound.ts";
import {BinaryWriter} from "../serialization/BinaryWriter.ts";
import {NbtTypeId} from "./NbtType.ts";
import type {NbtCompoundArray} from "./element/NbtCompoundArray.ts";

const REG = /^[a-zA-Z0-9_]+$/;

export class NbtSerialization {
    public static toRootBinary(compound: NbtCompound): Uint8Array<ArrayBuffer> {
        const writer = new BinaryWriter();

        writer.writeInt32(NbtCompound.MAGIC);
        writer.writeInt16(NbtCompound.VERSION);
        compound.write(writer);

        return writer.toUint8Array();
    }

    public static toRootCompactBinary(compound: NbtCompound): Uint8Array<ArrayBuffer> {
        const writer = new BinaryWriter();

        writer.writeInt32(NbtCompound.MAGIC);
        writer.writeInt16(NbtCompound.VERSION);

        return this.toCompactBinary(compound, writer);
    }

    public static toCompactBinary(compound: NbtCompound, writer?: BinaryWriter): Uint8Array<ArrayBuffer> {
        if (!writer) writer = new BinaryWriter(1024);
        const scheme = new Map<string, KeyIndex>();

        this.updateScheme(compound, scheme);

        writer.writeVarUint(scheme.size);
        for (const {key, type} of scheme.values()) {
            writer.writeString(key);
            writer.writeInt8(type);
        }

        if (scheme.size > 0) {
            writer.pushBytes(this.writeWithScheme(compound, scheme));
        }

        writer.writeInt8(NbtTypeId.End);
        return writer.toUint8Array();
    }

    private static writeWithScheme(compound: NbtCompound, scheme: Map<string, KeyIndex>) {
        const writer = new BinaryWriter();

        for (const [key, element] of compound.iter()) {
            const type = element.type();
            const index = scheme.get(`${key}:${type}`)!.index;
            writer.writeVarUint(index);

            if (type === NbtTypeId.Compound) {
                const compound = element as NbtCompound;
                const nested = this.writeWithScheme(compound, scheme);
                writer.writeVarUint(nested.length);
                writer.pushBytes(nested);
                continue;
            }

            if (type === NbtTypeId.CompoundArray) {
                const list = (element as NbtCompoundArray).elements;
                writer.writeVarUint(list.length);
                for (const compound of list) {
                    const nested = this.writeWithScheme(compound, scheme);
                    writer.writeVarUint(nested.length);
                    writer.pushBytes(nested);
                }
                continue;
            }
            element.write(writer);
        }

        return writer.toUint8Array();
    }

    private static updateScheme(compound: NbtCompound, scheme: Map<string, KeyIndex>) {
        if (compound.size() === 0) return;

        for (const [key, element] of compound.iter()) {
            const type = element.type();
            const compositeKey = `${key}:${type}`;
            if (!scheme.has(compositeKey)) {
                scheme.set(compositeKey, {key, type, index: scheme.size});
            }

            if (type === NbtTypeId.Compound) {
                this.updateScheme(element as NbtCompound, scheme);
                continue;
            }

            if (type === NbtTypeId.CompoundArray) {
                const values = element as NbtCompoundArray;
                for (const compound of values.elements) {
                    this.updateScheme(compound, scheme);
                }
            }
        }
    }

    public static toSNbt(compound: NbtCompound, pretty = false, indent = 0, color = false): string {
        const entries: string[] = [];
        const delimiter = pretty ? ': ' : ':';
        const spacing = pretty ? ' '.repeat(indent) : '';
        const newline = pretty ? '\n' : '';
        const innerIndent = pretty ? ' '.repeat(indent + 2) : '';

        for (const [key, element] of compound.iter()) {
            const safeKey = REG.test(key)
                ? `"${key}"`
                : `"${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
            const type = element.type();

            let valStr: string;
            switch (type) {
                case NbtTypeId.End:
                    continue;
                case NbtTypeId.Compound:
                    valStr = this.toSNbt((element as NbtCompound), pretty, indent + 2, color);
                    break;
                case NbtTypeId.CompoundArray:
                    const listItems = (element as NbtCompoundArray).elements
                        .map(comp => this.toSNbt(comp, pretty, indent + 2, color))
                        .join(',');
                    valStr = `[${listItems}]`;
                    break;
                default:
                    valStr = element.toSNBT(pretty, color);
            }

            const colorKey = color ? `%c#C77DBB;${safeKey}\x1b[m` : safeKey;
            const value = color ? this.dyeing(type, valStr) : valStr;
            entries.push(`${innerIndent}${colorKey}${delimiter}${value}`);
        }

        return entries.length !== 0
            ? `{${newline}${entries.join(`,${newline}`)}${newline}${spacing}}`
            : '{}';
    }

    private static dyeing(type: NbtTypeId, snbt: string): string {
        if (type >= NbtTypeId.Int8 && type <= NbtTypeId.Uint32) {
            return `%c#2AACB8;${snbt}\x1b[m`;
        }
        if (type === NbtTypeId.String) {
            return `%c#6AAB73;${snbt}\x1b[m`;
        }
        if (type >= NbtTypeId.Int8Array && type <= NbtTypeId.Uint32Array) {
            const keyword = snbt.charAt(1);
            const nums = snbt
                .substring(3, snbt.length - 1)
                .split(',')
                .join('\x1b[m,%c#2AACB8;');
            return `[%c#CF8E6D;${keyword};%c#2AACB8;${nums}\x1b[m]`;
        }

        if (type === NbtTypeId.StringArray) {
            const str = snbt.substring(1, snbt.length - 1)
                .split(',')
                .join('\x1b[m,%c#6AAB73;');
            return `[%c#6AAB73;${str}\x1b[m]`;
        }
        return snbt;
    }
}

type KeyIndex = Readonly<{ key: string, type: number, index: number }>;
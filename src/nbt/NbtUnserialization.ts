import {BinaryReader} from "../serialization/BinaryReader.ts";
import {NbtCompound} from "./element/NbtCompound.ts";
import {NbtTypeId} from "./NbtType.ts";
import {NbtTypes} from "./NbtTypes.ts";
import {NbtAccounter} from "./NbtAccounter.ts";
import {Log} from "../utils/Log.ts";

type KeyType = Readonly<{ key: string, type: number }>;

export class NbtUnserialization {
    private static checkMagic(buffer: Uint8Array<ArrayBuffer>) {
        const reader = new BinaryReader(buffer);

        const magic = reader.readInt32();
        if (magic !== NbtCompound.MAGIC) {
            Log.warn('Invalid magic number');
            return null;
        }

        const version = reader.readInt16();
        if (version !== NbtCompound.VERSION) {
            Log.warn(`Unsupported version: ${version}`);
            return null;
        }
        return reader;
    }

    public static fromRootBinary(
        buffer: Uint8Array<ArrayBuffer>,
        accounter: NbtAccounter = NbtAccounter.defaultQuota()
    ): NbtCompound | null {
        const reader = this.checkMagic(buffer);
        if (!reader) return null;
        return NbtCompound.TYPE.read(reader, accounter);
    }

    public static fromBinary(
        buffer: Uint8Array<ArrayBuffer>,
        accounter: NbtAccounter = NbtAccounter.defaultQuota(),
    ): NbtCompound {
        const reader = new BinaryReader(buffer);
        return NbtCompound.TYPE.read(reader, accounter);
    }

    public static fromRootCompactBinary(
        buffer: Uint8Array<ArrayBuffer>,
        accounter: NbtAccounter = NbtAccounter.defaultQuota(),
    ): NbtCompound | null {
        const reader = this.checkMagic(buffer);
        if (!reader) return null;
        return this.fromCompactBinary(reader.readSlice(reader.bytesRemaining()), accounter);
    }

    public static fromCompactBinary(
        buffer: Uint8Array<ArrayBuffer>,
        accounter: NbtAccounter = NbtAccounter.defaultQuota(),
    ): NbtCompound {
        const reader = new BinaryReader(buffer);

        const schemeSize = reader.readVarUint();
        if (schemeSize === 0) {
            accounter.account(64);
            return new NbtCompound();
        }

        const usage = accounter.getUsage();
        const depth = accounter.getDepth();
        const scheme: KeyType[] = [];
        for (let i = 0; i < schemeSize; i++) {
            const key = reader.readString();
            accounter.accountKey(key);
            accounter.account(1);
            scheme.push({
                key,
                type: reader.readInt8()
            });
        }

        // scheme 表在解析时已受配额约束; 这里退还其 usage,
        // 避免键表挤占 payload 的实际可用配额
        accounter.resetTo(usage, depth);

        const payloadEnd = buffer.length - 1;
        const endTag = buffer[payloadEnd];
        if (endTag !== NbtTypeId.End) {
            throw new Error(`Expected End tag, got ${endTag}`);
        }

        const payload = buffer.subarray(reader.getOffset(), payloadEnd);
        return this.parsePayload(payload, scheme, accounter);
    }

    private static parsePayload(
        buffer: Uint8Array<ArrayBuffer>,
        scheme: KeyType[],
        accounter: NbtAccounter,
    ) {
        accounter.pushStack();
        accounter.account(64); // compound object + map

        try {
            const reader = new BinaryReader(buffer);
            const compound = new NbtCompound();
            while (reader.bytesRemaining() > 0) {
                this.readField(reader, scheme, compound, accounter);
            }

            return compound;
        } finally {
            accounter.popStack();
        }
    }

    private static readField(
        reader: BinaryReader,
        scheme: KeyType[],
        compound: NbtCompound,
        accounter: NbtAccounter,
    ): void {
        const index = reader.readVarUint();
        if (index >= scheme.length) {
            throw new Error(`Invalid scheme index: ${index}`);
        }

        const {key, type} = scheme[index];
        accounter.accountKey(key);

        if (type === NbtTypeId.Compound) {
            const nestedLen = reader.readVarUint();
            const nestedBuf = reader.readSlice(nestedLen);
            const nested = this.parsePayload(nestedBuf, scheme, accounter);
            compound.setCompound(key, nested);
            return;
        }
        if (type === NbtTypeId.CompoundArray) {
            const count = reader.readVarUint();
            accounter.account(64); // array header
            accounter.accountPer(32, count); // slots
            const list: NbtCompound[] = [];
            for (let i = 0; i < count; i++) {
                const nestedLen = reader.readVarUint();
                const nestedBuf = reader.readSlice(nestedLen);
                const nested = this.parsePayload(nestedBuf, scheme, accounter);
                list.push(nested);
            }
            compound.setCompoundArray(key, list);
            return;
        }
        compound.set(key, NbtTypes.getTypeByIndex(type).read(reader, accounter));
    }
}
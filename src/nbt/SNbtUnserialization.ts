import type {NbtElement} from "./element/NbtElement.ts";
import {NbtCompound} from "./element/NbtCompound.ts";
import {StringReader} from "../brigadier/StringReader.ts";
import {NbtTypeId} from "./NbtType.ts";
import {NbtInt8} from "./element/NbtInt8.ts";
import {NbtString} from "./element/NbtString.ts";
import {NbtInt16} from "./element/NbtInt16.ts";
import {NbtUint32} from "./element/NbtUint32.ts";
import {NbtFloat} from "./element/NbtFloat.ts";
import {NbtDouble} from "./element/NbtDouble.ts";
import {NbtInt32} from "./element/NbtInt32.ts";
import {NbtInt32Array} from "./element/NbtInt32Array.ts";
import {NbtCompoundArray} from "./element/NbtCompoundArray.ts";
import {NbtStringArray} from "./element/NbtStringArray.ts";
import {NbtDoubleArray} from "./element/NbtDoubleArray.ts";
import {NbtInt8Array} from "./element/NbtInt8Array.ts";
import {NbtInt16Array} from "./element/NbtInt16Array.ts";
import {NbtFloatArray} from "./element/NbtFloatArray.ts";
import {NbtUint32Array} from "./element/NbtUint32Array.ts";
import {NbtUint8Array} from "./element/NbtUint8Array.ts";
import {NbtAccounter} from "./NbtAccounter.ts";

export class SNbtUnserialization {
    private static readonly NUMBER_TYPES = [NbtTypeId.Int8, NbtTypeId.Int16, NbtTypeId.Int32, NbtTypeId.Uint32, NbtTypeId.Float, NbtTypeId.Double];
    private static readonly NUMBER_ARRAY_PREFIX = ['b', 'B', 'S', 'i', 'I', 'F', 'D'];
    private static readonly NUMBER_SUFFIX = ['b', 's', 'u', 'f', 'd', 'i'].map(c => c.charCodeAt(0));
    private static readonly SPECIAL_SUFFIX = ['f', 'd'].map(c => c.charCodeAt(0));

    private static readonly SPECIAL_NUMBER_HEAD: Map<number, string> = new Map([
        [45, '-Infinity'],
        [73, 'Infinity'],
        [78, 'NaN']
    ])

    public static fromSNbt(snbt: string, accounter: NbtAccounter = NbtAccounter.defaultQuota()): NbtCompound {
        const reader = new StringReader(snbt);
        reader.skipAnyWhitespace();
        reader.expect('{');
        return this.parseStringCompound(reader, accounter);
    }

    public static parseStringCompound(reader: StringReader, accounter: NbtAccounter = NbtAccounter.defaultQuota()): NbtCompound {
        accounter.pushStack();
        accounter.account(64); // compound object + map

        const compound = new NbtCompound();
        try {
            return this.doParseStringCompound(reader, compound, accounter);
        } finally {
            accounter.popStack();
        }
    }

    private static doParseStringCompound(reader: StringReader, compound: NbtCompound, accounter: NbtAccounter) {
        while (true) {
            reader.skipAnyWhitespace();
            if (reader.peek() === '}') {
                reader.skip();
                break;
            }

            let key: string;
            if (StringReader.isQuotedStringStart(reader.peek())) {
                key = reader.readQuotedString();
            } else {
                key = reader.readUnquotedString();
            }

            reader.skipAnyWhitespace();
            reader.expect(':');

            // 键先于值记账, 保证配额在分配前生效
            accounter.accountKey(key);
            const nbt = this.parseValue(reader, accounter);
            compound.set(key, nbt);

            reader.skipAnyWhitespace();
            if (reader.peek() === ',') {
                reader.skip();
                continue;
            }
            if (reader.peek() === '}') {
                continue;
            }
            throw new Error(`Expected ',' or '}' after value at ${reader.getCursor()}`);
        }

        return compound;
    }

    private static parseValue(reader: StringReader, accounter: NbtAccounter): NbtElement {
        reader.skipAnyWhitespace();

        // Compound
        if (reader.peek() === '{') {
            reader.skip();
            return this.parseStringCompound(reader, accounter);
        }

        // Array
        if (reader.peek() === '[') {
            reader.skip();
            return this.parseArray(reader, accounter);
        }

        // Boolean
        const cursor = reader.getCursor();
        if (reader.getString().startsWith('true', cursor)) {
            accounter.account(33);
            reader.setCursor(reader.getCursor() + 4);
            return NbtInt8.bool(true);
        }
        if (reader.getString().startsWith('false', cursor)) {
            accounter.account(33);
            reader.setCursor(reader.getCursor() + 5);
            return NbtInt8.bool(false);
        }

        // String
        if (StringReader.isQuotedStringStart(reader.peek())) {
            accounter.account(48); // object + string header
            const str = reader.readQuotedString();
            accounter.accountPer(2, str.length);
            return NbtString.of(str);
        }

        // Number
        return this.parseNumber(reader, false, accounter) as NbtElement;
    }

    private static parseNumber(reader: StringReader, raw = false, accounter: NbtAccounter): NbtElement | number {
        const text = reader.getString();
        const start = reader.getCursor();
        const total = text.length;
        if (start >= total) {
            throw new Error(`Unexpected end of input at ${start}`);
        }

        let cursor = start;
        let special = false;

        // NaN / Infinity / -Infinity
        const hit = this.SPECIAL_NUMBER_HEAD.get(text.charCodeAt(cursor));
        if (hit !== undefined && text.startsWith(hit, cursor)) {
            cursor += hit.length;
            special = true;
        } else {
            while (cursor < total && StringReader.isAllowedNumCode(text.charCodeAt(cursor))) {
                cursor++;
            }
            if (cursor === start) {
                throw new Error(`Unexpected token at ${start}: ${text.slice(start, start + 10)}`);
            }
        }

        const token = text.substring(start, cursor);
        const num = Number(token);
        if (!special && Number.isNaN(num)) {
            throw new Error(`Invalid number: ${token}`);
        }

        let suffix = '';
        if (cursor < total) {
            const next = text.charCodeAt(cursor) | 0x20; // 转小写
            const allowed = special ? this.SPECIAL_SUFFIX : this.NUMBER_SUFFIX;
            if (allowed.includes(next)) {
                suffix = String.fromCharCode(next);
                cursor++;
            }
        }
        reader.setCursor(cursor);

        if (raw) return num;
        // 整数类型会截断,这里四舍五入
        switch (suffix) {
            case 'b':
                accounter.account(33);
                return NbtInt8.of(Math.round(num));
            case 's':
                accounter.account(34);
                return NbtInt16.of(Math.round(num));
            case 'i':
                accounter.account(36);
                return NbtInt32.of(Math.round(num));
            case 'u':
                accounter.account(36);
                return NbtUint32.of(Math.round(num));
            case 'f':
                accounter.account(36);
                return NbtFloat.of(num);
            case 'd':
                accounter.account(40);
                return NbtDouble.of(num);
            default:
                if (Number.isSafeInteger(num)) {
                    accounter.account(36);
                    return NbtInt32.of(Math.round(num));
                }
                accounter.account(40);
                return NbtDouble.of(num);
        }
    }

    private static parseArray(reader: StringReader, accounter: NbtAccounter): NbtElement {
        reader.skipAnyWhitespace();

        if (reader.peek() === ']') {
            reader.skip();
            accounter.account(64); // array header
            return new NbtInt32Array(new Int32Array(0));
        }

        const prefix = reader.peek();
        if (this.NUMBER_ARRAY_PREFIX.includes(prefix)) {
            reader.skip();
            if (reader.peek() !== ';') {
                throw new Error(`Expected ';' in array at ${reader.getCursor()}`);
            }
            reader.skip();
            return this.parseNumArray(reader, prefix, accounter);
        }

        const items: NbtElement[] = [];
        while (true) {
            const item = this.parseValue(reader, accounter);
            items.push(item);

            reader.skipAnyWhitespace();
            if (reader.peek() === ',') {
                reader.skip();
            } else if (reader.peek() === ']') {
                reader.skip();
                break;
            } else {
                throw new Error(`Expected ',' or ']' in array at ${reader.getCursor()}`);
            }
        }

        // Infer array type
        const types = new Set(items.map(i => i.type()));
        if (types.size === 0) {
            accounter.account(64); // array header
            return new NbtInt32Array(new Int32Array(0));
        }

        if (types.size === 1) {
            const t = items[0].type();
            if (t === NbtTypeId.Compound) {
                accounter.account(64); // array header
                accounter.accountPer(32, items.length); // slots
                return new NbtCompoundArray(items as NbtCompound[]);
            }

            if (t === NbtTypeId.String) {
                // parseValue 已按 "槽位 32 + 头 16 + 2/字符" 记过每个字符串, 不再额外记槽位
                accounter.account(64); // array header
                const strings = (items as NbtString[])
                    .map(i => i.value);
                return new NbtStringArray(strings);
            }
        }

        console.warn('Mixed array types, falling back to NumberArray');

        const numType: number[] = this.NUMBER_TYPES;
        const nums = items
            .filter(i => numType.includes(i.type()))
            .map(num => (num as NbtDouble).value);

        accounter.account(64); // array header
        accounter.accountPer(8, nums.length);
        return NbtDoubleArray.create(nums);
    }

    private static parseNumArray(reader: StringReader, type: string, accounter: NbtAccounter): NbtElement {
        accounter.account(64); // array header

        const items: number[] = [];
        reader.skipAnyWhitespace();
        if (reader.peek() === ']') {
            // empty number array
            reader.skip();
        } else while (true) {
            reader.skipAnyWhitespace();
            const item = this.parseNumber(reader, true, accounter) as number;
            items.push(item);

            reader.skipAnyWhitespace();
            if (reader.peek() === ',') {
                reader.skip();
            } else if (reader.peek() === ']') {
                reader.skip();
                break;
            } else {
                throw new Error(`Expected ',' or ']' in array at ${reader.getCursor()}`);
            }
        }

        switch (type) {
            case 'b':
                accounter.accountPer(1, items.length);
                return NbtInt8Array.create(items);
            case 'B':
                accounter.accountPer(1, items.length);
                return NbtUint8Array.create(items);
            case 'S':
                accounter.accountPer(2, items.length);
                return NbtInt16Array.create(items);
            case 'i':
                accounter.accountPer(4, items.length);
                return NbtInt32Array.create(items);
            case 'I':
                accounter.accountPer(4, items.length);
                return NbtUint32Array.create(items);
            case 'F':
                accounter.accountPer(4, items.length);
                return NbtFloatArray.create(items);
            default:
                accounter.accountPer(8, items.length);
                return NbtDoubleArray.create(items);
        }
    }
}

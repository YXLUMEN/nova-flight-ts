import type {ArgumentType} from "../../brigadier/ArgumentType.ts";
import type {StringReader} from "../../brigadier/StringReader.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {Suggestions} from "../../brigadier/suggestion/Suggestions.ts";
import {SNbtUnserialization} from "../../nbt/SNbtUnserialization.ts";

export class NbtCompoundArgumentType implements ArgumentType<NbtCompound> {
    public static nbt() {
        return new NbtCompoundArgumentType();
    }

    public parse(reader: StringReader): NbtCompound {
        reader.expect('{');
        return SNbtUnserialization.parseStringCompound(reader);
    }

    public listSuggestions(): Promise<Suggestions> {
        return Suggestions.empty();
    }
}
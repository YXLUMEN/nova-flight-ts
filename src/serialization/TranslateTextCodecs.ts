import type {Codec} from "./Codec.ts";
import {MAX_TRANSLATION_DEPTH, type TextComponent, TranslatableText} from "../i18n/TranslatableText.ts";
import {Codecs} from "./Codecs.ts";
import {Optional} from "../utils/Optional.ts";
import {DataResult} from "./DataResult.ts";
import {NbtString} from "../nbt/element/NbtString.ts";

const CACHE: Codec<TextComponent>[] = new Array(18).fill(null);

export class TranslateTextCodecs {
    public static readonly CODEC: Codec<TranslatableText> = Codecs.group<TranslatableText>(
        Codecs.field('key', Codecs.STRING).for(val => val.key),
        Codecs.optionField('args', Codecs.listOf(this.createCodec(0))).forNullable(val => val.args),
    ).apply((v1: string, v2: Optional<TextComponent[]>) => new TranslatableText(v1, v2.getOrNull()),
        'TranslatableTextCodec'
    );
    static {
        CACHE[18] = Codecs.never(() => `nesting exceeds maximum depth of ${MAX_TRANSLATION_DEPTH}`);
    }

    private static createCodec(depth: number): Codec<TextComponent> {
        const cache = CACHE[depth];
        if (cache) return cache;
        if (depth >= MAX_TRANSLATION_DEPTH) return CACHE[18];

        const argsCodec = TranslateTextCodecs.createCodec(depth + 1);
        const codec = Codecs.of<TextComponent>(
            value => {
                return typeof value === 'string'
                    ? DataResult.ok(NbtString.of(value))
                    : argsCodec.encode(value);
            },
            input => {
                return input instanceof NbtString
                    ? DataResult.ok(input.value)
                    : DataResult.err('');
            }
        );

        CACHE[depth] = cache;
        return codec;
    }
}
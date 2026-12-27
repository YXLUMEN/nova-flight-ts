import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import type {Codec} from "../../serialization/Codec.ts";
import type {Holder} from "../../registry/Holder.ts";
import type {Item} from "../Item.ts";
import type {Identifier} from "../../registry/Identifier.ts";
import type {ComponentMap} from "../../component/ComponentMap.ts";
import {createTranslationKey} from "../../utils/Strings.ts";
import {UpgradeDefinition} from "./UpgradeDefinition.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";
import {Registries} from "../../registry/Registries.ts";
import {Codecs} from "../../serialization/Codecs.ts";
import {TranslateTextCodecs} from "../../serialization/TranslateTextCodecs.ts";
import {TranslatableText} from "../../i18n/TranslatableText.ts";
import {UpgradeEffectComponents} from "./UpgradeEffectComponents.ts";
import {EmptyComponent} from "../../component/EmptyComponent.ts";

export class Upgrade {
    public static readonly DIRECT_CODEC: Codec<Upgrade> = Codecs.group<Upgrade>()
        .field(Codecs.field('desc', TranslateTextCodecs.CODEC).for(val => val.description))
        .field(UpgradeDefinition.MAP_CODEC.for(val => val.definition))
        .field(Codecs.defaultField('effects', UpgradeEffectComponents.CODEC, EmptyComponent.INSTANCE).for(val => val.effects))
        .apply(Upgrade.new);

    public static readonly CODEC: Codec<Holder<Upgrade>> = Codecs.registry(Registries.UPGRADE);
    public static readonly PACKET_CODEC: PacketCodec<Holder<Upgrade>> = PacketCodecs.registryEntry(Registries.UPGRADE);

    public readonly description: TranslatableText;
    public readonly definition: UpgradeDefinition;
    public readonly effects: ComponentMap;

    public constructor(description: TranslatableText, definitions: UpgradeDefinition, effects: ComponentMap) {
        this.description = description;
        this.definition = definitions;
        this.effects = effects;
    }

    public static new(description: TranslatableText, definitions: UpgradeDefinition, effects: ComponentMap): Upgrade {
        return new Upgrade(description, definitions, effects);
    }

    public toString(): string {
        return `Upgrade[${this.description.key}]`;
    }

    public static builder() {
        return new UpgradeBuilder();
    }
}

class UpgradeBuilder {
    private supported: HolderSet<Item> | null = null;
    private exclusive: HolderSet<Upgrade> | null = null;
    private effects: ComponentMap | null = null;

    public support(item: IterHolder<Item> | null | undefined) {
        this.supported = item == null ? null : new Set(item);
        return this;
    }

    public exclude(upgrade: IterHolder<Upgrade> | null | undefined) {
        this.exclusive = upgrade == null ? null : new Set(upgrade);
        return this;
    }

    public build(descriptionKey: Identifier) {
        const key = TranslatableText.of(createTranslationKey('upgrade', descriptionKey));
        return new Upgrade(key, new UpgradeDefinition(this.supported, this.exclusive), this.effects ?? EmptyComponent.INSTANCE);
    }
}

type HolderSet<T> = Set<Holder<T>>;
type IterHolder<T> = Iterable<Holder<T>>;

export {type UpgradeBuilder};
import type {Item} from "../Item.ts";
import type {Upgrade} from "./Upgrade.ts";
import type {Optional} from "../../utils/Optional.ts";
import type {RegistryEntry} from "../../registry/tag/RegistryEntry.ts";
import {Codecs} from "../../serialization/Codecs.ts";
import {Registries} from "../../registry/Registries.ts";

export class UpgradeDefinition {
    public static readonly MAP_CODEC = Codecs.plain(
        Codecs.group<UpgradeDefinition>(
            Codecs.optionField('supported', Codecs.setOf(Codecs.registry(Registries.ITEM))).forNullable(val => val.supported),
            Codecs.optionField('exclusive', Codecs.setOf(Codecs.registry(Registries.UPGRADE))).forNullable(val => val.exclusive),
        ),
        UpgradeDefinition.create
    );

    public constructor(
        public readonly supported: HolderSet<Item> | null = null,
        public readonly exclusive: HolderSet<Upgrade> | null = null,
    ) {
    }

    public static create(supported: Optional<HolderSet<Item>>, exclusive: Optional<HolderSet<Upgrade>>) {
        return new UpgradeDefinition(supported.getOrNull(), exclusive.getOrNull());
    }
}

type HolderSet<T> = Set<RegistryEntry<T>>;
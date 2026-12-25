import type {RegistryEntry} from "../../registry/tag/RegistryEntry.ts";
import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import type {Codec} from "../../serialization/Codec.ts";
import {IllegalArgumentError} from "../../type/errors.ts";
import {Upgrade} from "./Upgrade.ts";
import {Codecs} from "../../serialization/Codecs.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";

export class ItemUpgrades {
    public static readonly EMPTY = new ItemUpgrades(new Map());

    public static readonly CODEC: Codec<ItemUpgrades> = Codecs.map(
        Codecs.mapRecord(Upgrade.CODEC, Codecs.range(Codecs.INT16, 0, 255)),
        val => new ItemUpgrades(val),
        val => val.upgrades,
    );
    public static readonly PACKET_CODEC: PacketCodec<ItemUpgrades> = PacketCodecs.adapt(
        PacketCodecs.mapOf(Map, Upgrade.PACKET_CODEC, PacketCodecs.VAR_UINT),
        val => val.upgrades,
        val => new ItemUpgrades(val)
    );

    private readonly upgrades: Map<RegistryEntry<Upgrade>, number>;

    private constructor(upgrades: Map<RegistryEntry<Upgrade>, number>) {
        this.upgrades = upgrades;

        for (const [upgrade, level] of upgrades) {
            if (level < 0 || level > 255) {
                throw new IllegalArgumentError(`Upgrade ${upgrade} has invalid level ${level}`);
            }
        }
    }

    public levelOf(upgrade: RegistryEntry<Upgrade>): number {
        return this.upgrades.get(upgrade) ?? 0;
    }

    public iter() {
        return this.upgrades.entries();
    }

    public size() {
        return this.upgrades.size;
    }

    public toString() {
        return `ItemUpgrade{${this.upgrades}}`;
    }

    public static readonly Mutable = class {
        private readonly upgrades: Map<RegistryEntry<Upgrade>, number> = new Map();

        public constructor(upgrades?: ItemUpgrades) {
            if (upgrades) for (const [k, v] of upgrades.upgrades) this.upgrades.set(k, v);
        }

        public from(upgrades: ItemUpgrades): this {
            for (const [k, v] of upgrades.upgrades) {
                this.upgrades.set(k, v);
            }
            return this;
        }

        public set(upgrade: RegistryEntry<Upgrade>, level: number): this {
            if (level <= 0) this.upgrades.delete(upgrade);
            else this.upgrades.set(upgrade, Math.min(255, level));
            return this;
        }

        public freeze() {
            return new ItemUpgrades(this.upgrades);
        }
    }
}

export type MutableItemUpgrades = InstanceType<typeof ItemUpgrades.Mutable>;
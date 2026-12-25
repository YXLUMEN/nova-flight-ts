import type {Registry} from "./Registry.ts";
import type {DamageType} from "../entity/damage/DamageType.ts";
import type {EntityType} from "../entity/EntityType.ts";
import type {StatusEffect} from "../entity/effect/StatusEffect.ts";
import type {Attribute} from "../entity/attribute/Attribute.ts";
import type {SoundEvent} from "../sound/SoundEvent.ts";
import type {Item} from "../item/Item.ts";
import type {DataComponentType} from "../component/DataComponentType.ts";
import type {VisualEffectType} from "../effect/VisualEffectType.ts";
import type {Tech} from "../world/tech/Tech.ts";
import type {Block} from "../block/Block.ts";
import type {ParticleEffectType} from "../effect/particle/ParticleEffectType.ts";
import type {MutationType} from "../world/element/MutationType.ts";
import {Identifier} from "./Identifier.ts";
import {RegistryKey} from "./RegistryKey.ts";
import type {Upgrade} from "../item/upgrade/Upgrade.ts";

export class RegistryKeys {
    public static readonly DAMAGE_TYPE: RegistryKey<Registry<DamageType>> = this.of('damage_type');
    public static readonly STATUS_EFFECT: RegistryKey<Registry<StatusEffect>> = this.of('status_effect');
    public static readonly ENTITY_TYPE: RegistryKey<Registry<EntityType<any>>> = this.of('entity_type');
    public static readonly ATTRIBUTE: RegistryKey<Registry<Attribute>> = this.of('attribute');
    public static readonly SOUND_EVENT: RegistryKey<Registry<SoundEvent>> = this.of('sound_event');
    public static readonly AUDIOS: RegistryKey<Registry<SoundEvent>> = this.of('audios');
    public static readonly ITEM: RegistryKey<Registry<Item>> = this.of('item');
    public static readonly DATA_COMPONENT_TYPE: RegistryKey<Registry<DataComponentType<any>>> = this.of('data_component_type');
    public static readonly VISUAL_EFFECT_TYPE: RegistryKey<Registry<VisualEffectType<any>>> = this.of('visual_effect');
    public static readonly TECH: RegistryKey<Registry<Tech>> = this.of('tech');
    public static readonly BLOCK: RegistryKey<Registry<Block>> = this.of('block');
    public static readonly PARTICLES: RegistryKey<Registry<ParticleEffectType>> = this.of('particle');
    public static readonly MUTATION: RegistryKey<Registry<MutationType<any>>> = this.of('mutation');
    public static readonly UPGRADE: RegistryKey<Registry<Upgrade>> = this.of('upgrade');
    public static readonly UPGRADE_COMPONENT_TYPE: RegistryKey<Registry<DataComponentType<any>>> = this.of('upgrade_component_type');

    private static of<T>(id: string): RegistryKey<T> {
        return RegistryKey.ofRegistry(Identifier.ofVanilla(id));
    }
}

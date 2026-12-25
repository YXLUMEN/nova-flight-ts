import type {UnaryOperator} from "../../type/types.ts";
import type {Codec} from "../../serialization/Codec.ts";
import type {ComponentMap} from "../../component/ComponentMap.ts";
import {type ComponentBuilder, DataComponentType} from "../../component/DataComponentType.ts";
import {Identifier} from "../../registry/Identifier.ts";
import {Registry} from "../../registry/Registry.ts";
import {Registries} from "../../registry/Registries.ts";
import {Codecs} from "../../serialization/Codecs.ts";
import {SimpleComponentMap} from "../../component/SimpleComponentMap.ts";
import {UpgradeAttributeEffect} from "./effects/UpgradeAttributeEffect.ts";

export class UpgradeEffectComponents {
    public static readonly CODEC: Codec<ComponentMap> = Codecs.map(
        Codecs.dispatchMap(
            Codecs.registryValue(Registries.UPGRADE_COMPONENT_TYPE),
            val => val.codecOrThrow()
        ),
        val => new SimpleComponentMap(val),
        val => val.map,
    );

    public static readonly ATTRIBUTES: DataComponentType<UpgradeAttributeEffect> = this.register('attribute',
        b => b.persistent(UpgradeAttributeEffect.CODEC)
    );

    private static register<T>(name: string, builderOperator: UnaryOperator<ComponentBuilder<T>>): DataComponentType<T> {
        const id = Identifier.ofVanilla(name);
        const builder = DataComponentType.builder<T>();
        const built = builderOperator(builder).build();
        return Registry.registerReferenceById(Registries.UPGRADE_COMPONENT_TYPE, id, built).getValue();
    }
}
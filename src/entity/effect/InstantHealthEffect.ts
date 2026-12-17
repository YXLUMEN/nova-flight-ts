import type {LivingEntity} from "../LivingEntity.ts";
import type {Entity} from "../Entity.ts";
import {InstantStatusEffect} from "./InstantStatusEffect.ts";
import {StatusEffectCategory} from "./StatusEffect.ts";

export class InstantHealthEffect extends InstantStatusEffect {
    public constructor() {
        super(StatusEffectCategory.BENEFICIAL, '#ff2424');
    }

    public override applyEffectTick(_source: Entity | null, entity: LivingEntity, amplifier: number): boolean {
        entity.heal(Math.max((4 << amplifier), 0));
        return true;
    }
}
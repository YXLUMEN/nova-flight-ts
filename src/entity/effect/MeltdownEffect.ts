import type {LivingEntity} from "../LivingEntity.ts";
import type {Entity} from "../Entity.ts";
import {StatusEffect} from "./StatusEffect.ts";

export class MeltdownEffect extends StatusEffect {
    public override applyEffectTick(source: Entity | null, entity: LivingEntity, amplifier: number): boolean {
        const world = entity.getWorld();
        const damageSource = world
            .getDamageSources()
            .explosion(null, source);

        const prob = Math.min(0.6, 0.01 + amplifier * 0.1);
        if (world.randoms.battle.nextBool(prob)) {
            entity.takeDamage(damageSource, entity.getMaxHealth());
        } else {
            entity.takeDamage(damageSource, amplifier + 1);
        }
        return true;
    }

    public override shouldApplyThisTick(tickCount: number): boolean {
        return tickCount % 10 === 0;
    }
}
import type {LivingEntity} from "../LivingEntity.ts";
import type {ClientWorld} from "../../client/ClientWorld.ts";
import {TAU} from "../../utils/math/math.ts";
import {StatusEffect, StatusEffectCategory} from "./StatusEffect.ts";

export class EMCStatus extends StatusEffect {
    public constructor() {
        super(StatusEffectCategory.HARMFUL, '#0033ff', true);
    }

    public override clientVisual(entity: LivingEntity) {
        const world = entity.getWorld() as ClientWorld;

        const pos = entity.positionRef;
        const angle = world.visualRandom.nextFloat() * TAU;
        const speed = 5 + world.visualRandom.nextFloat() * 2.5;

        world.addRawParticle(
            pos.x + Math.cos(angle) * 16,
            pos.y + Math.sin(angle) * 16,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            6, 1.5,
            '#6fd8ff'
        );
        return true;
    }

    public override shouldApplyThisTick(tickCount: number): boolean {
        return tickCount % 8 === 0;
    }
}
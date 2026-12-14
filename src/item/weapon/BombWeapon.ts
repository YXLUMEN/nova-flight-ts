import type {Entity} from "../../entity/Entity.ts";
import type {ItemStack} from "../ItemStack.ts";
import {isServer} from "../../configs/RuntimeConfig.ts";
import {World} from "../../world/World.ts";
import {SpecialWeapon} from "./SpecialWeapon.ts";
import {DataComponents} from "../../component/DataComponents.ts";
import {ExplosionVisual} from "../../world/element/explosion/ExplosionVisual.ts";
import {ExplosionBehaviour, ExplosionTag} from "../../world/element/explosion/ExplosionConfigs.ts";
import {ExplosiveBuilder} from "../../world/element/explosion/ExplosiveBuilder.ts";

export class BombWeapon extends SpecialWeapon {
    public override tryFire(stack: ItemStack, world: World, attacker: Entity) {
        if (isServer) {
            const visual = new ExplosionVisual(stack.getOr(DataComponents.EXPLOSION_RADIUS, 256));
            visual.shake = 0.4;

            const configs = new ExplosiveBuilder()
                .behaviour(ExplosionBehaviour.ONLY_DAMAGE)
                .tag(ExplosionTag.FUSION)
                .noDecay()
                .build();

            world.createExplosion(
                attacker,
                null,
                attacker.getX(),
                attacker.getY(),
                stack.getOr(DataComponents.EXPLOSION_POWER, 16),
                configs,
                visual
            );
        }
        this.setCooldown(stack, this.getMaxCooldown(stack));
    }

    public override getUiColor(): string {
        return '#ff9f43';
    }
}
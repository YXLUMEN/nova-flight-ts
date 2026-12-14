import type {World} from "../../world/World.ts";
import type {Entity} from "../../entity/Entity.ts";
import type {ItemStack} from "../ItemStack.ts";
import type {ServerWorld} from "../../server/ServerWorld.ts";
import {HALF_PI} from "../../utils/math/math.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {MissileEntity} from "../../entity/projectile/MissileEntity.ts";
import {EntityTypes} from "../../entity/EntityTypes.ts";
import {SoundEvents} from "../../sound/SoundEvents.ts";
import {SpecialWeapon} from "./SpecialWeapon.ts";
import {DataComponents} from "../../component/DataComponents.ts";

export class MissileWeapon extends SpecialWeapon {
    public override tryFire(stack: ItemStack, world: World, attacker: Entity): void {
        const random = world.randoms.bullet;
        const pos = attacker.positionRef;
        const missileCounts = stack.getOr(DataComponents.LAUNCH_COUNT, 8);
        const hitDamage = stack.getOr(DataComponents.ATTACK_DAMAGE, 10);
        const explosionDamage = stack.getOr(DataComponents.EXPLOSION_POWER, 10);
        const explosionRadius = stack.getOr(DataComponents.EXPLOSION_RADIUS, 72);

        let i = 1;
        const schedule = world.scheduleInterval(0.1, () => {
            if (i++ > missileCounts) {
                schedule.cancel();
                world.stopLoopSound(attacker, SoundEvents.MISSILE_LAUNCH_LOOP);
                return;
            }

            if (isClient) return;
            const side = (i % 2 === 0) ? 1 : -1;
            const yaw = attacker.getYaw();

            const driftAngle = yaw + side * (HALF_PI + random.rangeFloat(-0.2, 0.2));

            const missile = new MissileEntity(EntityTypes.MISSILE_ENTITY, world, attacker, driftAngle, hitDamage);
            missile.explosionDamage = explosionDamage;
            missile.explosionRadius = explosionRadius;
            missile.hoverDir = side;
            missile.setYaw(yaw);
            missile.setPosition(pos.x, pos.y);
            (world as ServerWorld).spawnEntity(missile);
        });

        world.schedule(0.8, () => world.playSound(attacker, SoundEvents.MISSILE_BLASTOFF));

        if (missileCounts > 8) {
            world.playLoopSound(attacker, SoundEvents.MISSILE_LAUNCH_LOOP);
        } else {
            world.playSound(attacker, SoundEvents.MISSILE_LAUNCH_COMP);
        }
        this.setCooldown(stack, this.getMaxCooldown(stack));
    }

    public override getUiColor(): string {
        return '#ff9f43';
    }
}
import type {Entity} from "../../../entity/Entity.ts";
import type {ServerWorld} from "../../../server/ServerWorld.ts";
import type {ItemStack} from "../../ItemStack.ts";
import {BaseWeapon} from "./BaseWeapon.ts";
import {CloudLightningEntity} from "../../../entity/projectile/CloudLightningEntity.ts";
import {EntityTypes} from "../../../entity/EntityTypes.ts";
import {DataComponents} from "../../../component/DataComponents.ts";
import {SoundEvents} from "../../../sound/SoundEvents.ts";

export class CloudLightningConduits extends BaseWeapon {
    protected override onFire(stack: ItemStack, world: ServerWorld, attacker: Entity): void {
        const random = stack.getRandom(world);
        const maxDamage = Math.ceil(stack.getOr(DataComponents.ATTACK_DAMAGE, 12));
        const damage = random.nextInt(4, maxDamage);
        const range = stack.getOr(DataComponents.ATTACK_RANGE, 128);

        const cloud = new CloudLightningEntity(EntityTypes.CLOUD_LIGHTNING_ENTITY, world, attacker, damage, range);
        this.setBulletByStack(cloud, attacker, stack, 10)
        world.spawnEntity(cloud);

        world.playSound(null, SoundEvents.CLOUD_LIGHTNING_FIRE);
    }

    public override getUiColor(): string {
        return '#b09eff';
    }

    protected override getMuzzleParticles(): number {
        return 0;
    }
}
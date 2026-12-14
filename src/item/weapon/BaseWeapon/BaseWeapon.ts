import type {ProjectileEntity} from "../../../entity/projectile/ProjectileEntity.ts";
import type {Entity} from "../../../entity/Entity.ts";
import type {ItemStack} from "../../ItemStack.ts";
import type {World} from "../../../world/World.ts";
import type {ClientWorld} from "../../../client/ClientWorld.ts";
import type {ServerWorld} from "../../../server/ServerWorld.ts";
import type {PlayerEntity} from "../../../entity/player/PlayerEntity.ts";
import type {ServerPlayerEntity} from "../../../server/entity/ServerPlayerEntity.ts";
import type {Random} from "../../../utils/math/random/Random.ts";
import {isClient} from "../../../configs/RuntimeConfig.ts";
import {Weapon} from "../Weapon.ts";
import {ParticleEffects} from "../../../effect/particle/ParticleEffects.ts";
import {DataComponents} from "../../../component/DataComponents.ts";

export abstract class BaseWeapon extends Weapon {
    public override inventoryTick(stack: ItemStack, _world: World, holder: Entity, slot: number, selected: boolean): void {
        const cooldown = stack.getOr(DataComponents.COOLDOWN, 0);
        if (cooldown > 0 && this.shouldCooldown(stack)) {
            this.setCooldown(stack, cooldown - 1);
        }

        if (holder.isPlayer() && stack.getOr(DataComponents.RELOADING, false)) {
            this.reloadAction(holder, stack, slot, selected);
        }
    }

    public override tryFire(stack: ItemStack, world: World, attacker: Entity) {
        if (!attacker.isPlayer()) return;

        const currentAmmo = stack.getDurability();
        if (currentAmmo === 0 && stack.isDamageable()) return;
        if (isClient) {
            this.spawnMuzzle(world as ClientWorld, attacker, this.getMuzzleParticles());
            return;
        }

        // reload
        const player = attacker as ServerPlayerEntity;
        const manager = player.cooldownManager;
        if (manager.isCoolingDown(this)) {
            if (!stack.getOr(DataComponents.RELOADING, false)) {
                return;
            }
            manager.set(this, 0);
            stack.remove(DataComponents.RELOADING);
        }

        stack.setDurability(currentAmmo - this.getAmmoConsume(stack));
        this.onFire(stack, world as ServerWorld, attacker);

        this.setCooldown(stack, this.getFireRate(stack));
        player.syncStack(stack);
    }

    protected abstract onFire(stack: ItemStack, world: ServerWorld, attacker: Entity): void;

    public onReload(player: ServerPlayerEntity, stack: ItemStack): void {
        if (stack.getDamage() === 0) return;

        const manager = player.cooldownManager;
        if (manager.isCoolingDown(this)) return;

        manager.set(this, this.getReloadTick(stack));
        stack.set(DataComponents.RELOADING, true);
        player.syncStack(stack);
    }

    protected restoreAmmo(stack: ItemStack, player: PlayerEntity) {
        stack.remove(DataComponents.RELOADING);
        player.cooldownManager.set(this, 0);
        stack.setDamage(0);
    }

    protected reloadAction(player: PlayerEntity, stack: ItemStack, slot: number, selected: boolean): void {
        const manager = player.cooldownManager;

        if (!this.canReload(player, stack, slot, selected)) {
            manager.set(this, 0);
            stack.remove(DataComponents.RELOADING);
            return;
        }

        if (!manager.isCoolingDown(this)) {
            this.restoreAmmo(stack, player);
        }
    }

    protected canReload(player: PlayerEntity, stack: ItemStack, slot: number, selected: boolean): boolean {
        const available = Math.min(4, player.getInventory().hotbarLength());
        const parallel = stack.getOr(DataComponents.RELOAD_IN_BACKGROUND, false);
        return selected || (parallel && slot < available);
    }

    public override canFire(stack: ItemStack): boolean {
        return this.getCooldown(stack) <= 0;
    }

    public getFireRate(stack: ItemStack): number {
        return this.getMaxCooldown(stack);
    }

    public getReloadTick(stack: ItemStack): number {
        return stack.getOr(DataComponents.MAX_RELOAD_TIME, 0);
    }

    public getBallisticSpeed(stack: ItemStack): number {
        return stack.getOr(DataComponents.BALLISTIC_SPEED, 0);
    }

    protected getAmmoConsume(stack: ItemStack): number {
        return stack.getOr(DataComponents.AMMO_CONSUME, 1);
    }

    public getMaxSpread(stack: ItemStack): number {
        return stack.getOr(DataComponents.MAX_SPREAD, 0);
    }

    public getAttackDamage(stack: ItemStack): number {
        return stack.getOr(DataComponents.ATTACK_DAMAGE, 1);
    }

    protected setBulletByStack(
        bullet: ProjectileEntity,
        attacker: Entity,
        stack: ItemStack,
        offset?: number,
        margin?: number,
        random?: Random,
    ) {
        this.setBullet(bullet, attacker, this.getBallisticSpeed(stack), offset, this.getMaxSpread(stack), margin, random);
    }

    protected setBullet(
        bullet: ProjectileEntity,
        attacker: Entity,
        speed: number,
        offset: number = 0,
        maxSpread = 1,
        margin = 0,
        random?: Random,
    ): void {
        random ??= bullet.getWorld().randoms.bullet;
        const pos = attacker.positionRef;
        const yaw = attacker.getYaw();

        const spread = Math.max(maxSpread, 0) * 0.01745329;
        const offsetYaw = yaw + random.rangeFloat(-spread, spread);
        const f = Math.cos(offsetYaw);
        const g = Math.sin(offsetYaw);

        bullet.setVelocity(f * speed, g * speed);
        bullet.setYaw(offsetYaw);

        const completeOffset = attacker.getDimensions().halfWidth + offset;
        bullet.setPosition(
            pos.x + f * completeOffset + f * margin,
            pos.y + g * completeOffset + g * margin,
        );
    }

    protected getMuzzleParticles(): number {
        return 4;
    }

    protected spawnMuzzle(world: ClientWorld, entity: Entity, particles: number): void {
        const pos = entity.positionRef;
        const yaw = entity.getYaw();
        const offset = entity.getDimensions().halfWidth;

        const x = Math.cos(yaw) * offset + pos.x;
        const y = Math.sin(yaw) * offset + pos.y;

        world.addParticle(
            ParticleEffects.MUZZLE_SPARK,
            x, y,
            particles,
            yaw
        );
    }
}
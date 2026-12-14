import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {World} from "../../world/World.ts";
import type {DamageSource} from "../damage/DamageSource.ts";
import type {StatusEffectInstance} from "../effect/StatusEffectInstance.ts";
import type {Random} from "../../utils/math/random/Random.ts";
import {clamp} from "../../utils/math/math.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {MobEntity} from "./MobEntity.ts";
import {PlayerEntity} from "../player/PlayerEntity.ts";
import {EntityType} from "../EntityType.ts";
import {EntityAttributes} from "../attribute/EntityAttributes.ts";
import {DamageTypeTags} from "../../registry/tag/DamageTypeTags.ts";
import {EntityTypes} from "../EntityTypes.ts";
import {MobBulletEntity} from "../projectile/MobBulletEntity.ts";
import {StatusEffects} from "../effect/StatusEffects.ts";
import {BossKilled} from "../../event/events/entity/BossKilled.ts";
import {BossSpawn} from "../../event/events/entity/BossSpawn.ts";
import {DamageTypes} from "../damage/DamageTypes.ts";

export abstract class BossEntity extends MobEntity {
    public static hasBoss: boolean = false;

    public override verticalMovementDir = 0;

    protected readonly random: Random;
    protected readonly maxDamageCanTake: number;
    protected damageCooldown: number = 0;

    protected constructor(
        type: EntityType<BossEntity>,
        world: World,
        worth?: number,
        maxKillTime: number = 100,
    ) {
        BossEntity.hasBoss = true;
        super(type, world, worth);

        this.random = world.randoms.boss.split();
        this.maxDamageCanTake = Math.floor(this.getMaxHealth() / maxKillTime);

        world.events.emit(new BossSpawn(this));
    }

    public override tick() {
        super.tick();
        if (this.damageCooldown > 0) this.damageCooldown--;
    }

    public override isPushAble(): boolean {
        return false;
    }

    public override takeDamage(damageSource: DamageSource, damage: number): boolean {
        if (isClient) return false;
        if (this.damageCooldown > 0 && !damageSource.isIn(DamageTypeTags.BYPASSES_INVULNERABLE)) return false;

        if (super.takeDamage(damageSource, damage)) {
            this.damageCooldown = 10;
            return true;
        }
        return false;
    }

    protected override modifyAppliedDamage(source: DamageSource, damage: number): number {
        if (source.isOf(DamageTypes.KILL)) return damage;

        const attacker = source.getAttacker();
        if (!attacker || !attacker.isPlayer()) return 0.1;

        const modified = super.modifyAppliedDamage(source, damage);
        return clamp(modified, 0.1, this.maxDamageCanTake);
    }

    public override canHaveEffect(effect: StatusEffectInstance): boolean {
        return effect.type() !== StatusEffects.EROSION;
    }

    public override onDeath(damageSource: DamageSource) {
        super.onDeath(damageSource);
        BossEntity.hasBoss = false;

        const world = this.getWorld();
        if (world.isClient) return;

        const pos = this.positionRef;
        (world as ServerWorld).spawnRawParticle(
            pos.x, pos.y, 1, 1, 32,
            this.random.nextInt(12, 18),
            this.random.nextInt(16, 28), this.random.nextInt(12, 24),
            "#ffaa33", "#ff5454",
        );
    }

    protected override onDiscard() {
        super.onDiscard();
        this.getWorld().events.emit(new BossKilled(this.getWorld(), this));
    }

    public override attack(player: PlayerEntity) {
        const world = this.getWorld();
        player.takeDamage(
            world.getDamageSources().mobAttack(this), this.getAttributeValue(EntityAttributes.GENERIC_ATTACK_DAMAGE));
    }

    protected createBullet(): MobBulletEntity {
        return new MobBulletEntity(EntityTypes.ENEMY_BULLET_ENTITY, this.getWorld(), this, 4);
    }

    public override shouldRender(): boolean {
        return true;
    }

    protected override changeColor() {
        this.color.color = '#b30000';
    }
}
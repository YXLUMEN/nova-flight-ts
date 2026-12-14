import type {ClientWorld} from "../../../client/ClientWorld.ts";
import type {World} from "../../World.ts";
import type {Entity} from "../../../entity/Entity.ts";
import type {DamageSource} from "../../../entity/damage/DamageSource.ts";
import type {BlockChange} from "../../section/BlockChange.ts";
import {squareDist, squareDistVec2, TAU} from "../../../utils/math/math.ts";
import {isClient} from "../../../configs/RuntimeConfig.ts";
import {Vec2} from "../../../utils/math/Vec2.ts";
import {ProjectileEntity} from "../../../entity/projectile/ProjectileEntity.ts";
import {LivingEntity} from "../../../entity/LivingEntity.ts";
import {BatchBlockChangesPacket} from "../../../network/packet/common/BatchBlockChangesPacket.ts";
import {ServerCommonHandler} from "../../../server/network/handler/ServerCommonHandler.ts";
import {BlockCollision} from "../../collision/BlockCollision.ts";
import {ExplosionBehaviour, ExplosionConfigs, ExplosionTag} from "./ExplosionConfigs.ts";
import {ExplosionVisual} from "./ExplosionVisual.ts";
import {AABB} from "../../../utils/math/AABB.ts";
import {SoundEvents} from "../../../sound/SoundEvents.ts";
import {StatusEffectInstance} from "../../../entity/effect/StatusEffectInstance.ts";
import {ParticleEffects} from "../../../effect/particle/ParticleEffects.ts";
import {RadialRing} from "../../../effect/RadialRing.ts";

export class Explosion {
    public static readonly DEFAULT_CONFIGS = new ExplosionConfigs();
    public static readonly DEFAULT_VISUAL = new ExplosionVisual();

    private readonly world: World;
    private readonly x: number;
    private readonly y: number;

    private readonly source: Entity | null;
    private readonly power: number;
    private readonly damageSource: DamageSource;

    private readonly configs: ExplosionConfigs;
    private readonly visual: ExplosionVisual;

    public constructor(
        world: World,
        source: Entity | null,
        damageSource: DamageSource | null,
        x: number,
        y: number,
        power: number,
        configs: ExplosionConfigs | null,
        visual: ExplosionVisual | null
    ) {
        this.world = world;
        this.x = x;
        this.y = y;
        this.power = power;
        this.source = source;
        this.damageSource = damageSource === null ? world.getDamageSources().explosionInstance(this) : damageSource;
        this.configs = configs === null ? Explosion.DEFAULT_CONFIGS : configs;
        this.visual = visual === null ? Explosion.DEFAULT_VISUAL : visual;
    }

    public apply() {
        isClient ?
            this.summonExplosionVisual(this.world as ClientWorld) :
            this.applyExplosion();
    }

    public applyExplosion() {
        if (this.power === 0) return;

        const behavior = this.configs.behaviour;
        if (behavior === ExplosionBehaviour.EITHER) return;

        if (behavior === ExplosionBehaviour.BOTH ||
            behavior === ExplosionBehaviour.ONLY_DESTROY) {
            this.destroyBlock();
        }
        if (behavior === ExplosionBehaviour.BOTH ||
            behavior === ExplosionBehaviour.ONLY_DAMAGE) {
            if (this.configs.decay) this.damageEntities();
            else this.damageEntitiesInRange();
        }
    }

    private damageEntitiesInRange() {
        const radiusSq = this.visual.radius * this.visual.radius;
        const source = this.source instanceof ProjectileEntity ? this.source.getOwner() : this.source;

        const box = AABB.fromCenter(this.x, this.y, this.visual.radius, this.visual.radius);
        const entities = this.world.searchOtherEntities(
            source,
            box,
            entity => this.configs.canDamage(entity)
        );

        const halfR2 = this.configs.tag === ExplosionTag.FUSION ? Math.floor(this.visual.radius / 2) ** 2 : 0;
        for (const entity of entities) {
            const dist = squareDist(entity.getX(), entity.getY(), this.x, this.y);
            if (dist > radiusSq) continue;

            entity.takeDamage(this.damageSource, this.power);
            if (this.configs.statusEffect && entity instanceof LivingEntity) {
                entity.addStatusEffect(StatusEffectInstance.fromOther(this.configs.statusEffect), source);
            }

            if (halfR2 > 0 && halfR2 >= dist) {
                this.fusion(entity, this.power);
            }
        }
    }

    private damageEntities() {
        // power * 8
        // 系数 * 方块大小
        const radius = this.configs.visualRadius ? this.visual.radius : this.power * 8;
        const radiusSq = radius * radius;

        const box = new AABB(
            Math.floor(this.x - radius - 1),
            Math.floor(this.y - radius - 1),
            Math.floor(this.x + radius + 1),
            Math.floor(this.y + radius + 1),
        );

        const source = this.source instanceof ProjectileEntity ? this.source.getOwner() : this.source;

        const candidates = this.world.searchOtherEntities(
            source,
            box,
            entity => !entity.isImmuneToExplosion() && this.configs.canDamage(entity)
        );
        const start = new Vec2(this.x, this.y);

        const halfR2 = this.configs.tag === ExplosionTag.FUSION ? Math.floor(this.visual.radius / 2) ** 2 : 0;
        for (const entity of candidates) {
            const box = entity.getBoundingBox();
            const pos = entity.positionRef;
            const entityHit = box.containsVec(start) ? pos : box.raycast(start, pos);
            if (!entityHit) continue;

            const blockHit = this.world.raycast(start, pos);
            const entityDist = squareDistVec2(entityHit, start);
            if (!blockHit.missed && squareDistVec2(blockHit.pos, start) < entityDist) {
                continue;
            }

            const damage = this.power * (1 - entityDist / radiusSq);
            entity.takeDamage(this.damageSource, damage);
            if (this.configs.statusEffect && entity instanceof LivingEntity) {
                entity.addStatusEffect(StatusEffectInstance.fromOther(this.configs.statusEffect), source);
            }

            if (halfR2 > 0 && halfR2 >= squareDistVec2(start, pos)) {
                this.fusion(entity, this.power);
            }
        }
    }

    private destroyBlock() {
        const map = this.world.getMap();

        const rayCount = 32;
        const random = this.world.randoms.mutation;
        const changes: BlockChange[] = [];
        const start = new Vec2(this.x, this.y);

        const baseRadius = this.power * 8;

        for (let i = 0; i < rayCount; i++) {
            const angle = (i / rayCount) * TAU;
            const radius = baseRadius * random.rangeFloat(0.8, 1.2);

            const end = new Vec2(
                this.x + Math.cos(angle) * radius,
                this.y + Math.sin(angle) * radius
            );

            const power = this.power * random.rangeFloat(0.9, 1.1); // 0.9-1.1
            BlockCollision.raycast(
                start,
                end,
                {map, centerX: this.x, centerY: this.y, changes, power},
                (ctx, pos) => {
                    const x = pos.x;
                    const y = pos.y;

                    ctx.power -= 0.25;
                    if (ctx.power <= 0.1) return true;
                    if (ctx.map.get(x, y) === 0) return null;

                    ctx.power -= 0.5;
                    ctx.map.set(x, y, 0);
                    ctx.changes.push({type: 0, x, y});
                    return null;
                },
                () => null
            );
        }

        if (changes.length === 0) return;
        ServerCommonHandler.buildBatchWithEst(changes, () => 9, BatchBlockChangesPacket.from)
            .forEach(packet => this.world.sendPacket(packet));
    }

    private fusion(entity: Entity, damage: number) {
        if (!(entity instanceof LivingEntity)) return;

        const final = damage + Math.ceil(entity.getHealth() * 0.4);
        entity.takeDamage(this.damageSource, final);
    }

    public summonExplosionVisual(world: ClientWorld) {
        world.addParticle(
            ParticleEffects.EXPLOSION,
            this.x, this.y,
            this.visual.sparks
        );

        world.addParticle(
            ParticleEffects.EXPLOSION_DEBRIS,
            this.x, this.y,
            this.visual.fastSparks
        );

        const radius = this.configs.visualRadius ? this.visual.radius : this.power * 8;
        const vec = new Vec2(this.x, this.y);
        world.addEffect(null, new RadialRing(
            vec,
            radius * 0.2, radius * 1.1,
            8, this.visual.color
        ));

        if (this.configs.tag === ExplosionTag.FUSION) {
            const halfRadius = radius * 0.5;
            world.addEffect(null, new RadialRing(
                vec,
                halfRadius * 0.1, halfRadius * 1.1,
                16, '#e13600'
            ));
        }

        if (this.configs.sound !== SoundEvents.EMPTY) {
            world.playSound(null, this.configs.sound, 0.6);
        }
    }

    public getX() {
        return this.x;
    }

    public getY() {
        return this.y;
    }

    public getSource(): Entity | null {
        return this.source;
    }

    public getCausingEntity(): Entity | null {
        return Explosion.getCausingEntity(this.source);
    }

    public getDamageSource() {
        return this.damageSource;
    }

    public getPower() {
        return this.power;
    }

    public getConfigs() {
        return this.configs;
    }

    public getVisual() {
        return this.visual;
    }

    private static getCausingEntity(from: Entity | null): Entity | null {
        if (from === null) {
            return null;
        }

        if (from instanceof LivingEntity) {
            return from;
        }

        if (from instanceof ProjectileEntity) {
            return from.getOwner();
        }
        return null;
    }
}
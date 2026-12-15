import type {EntityHitResult} from "../../world/collision/EntityHitResult.ts";
import type {BlockHitResult} from "../../world/collision/BlockHitResult.ts";
import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {EntityType} from "../EntityType.ts";
import {wrapRadians} from "../../utils/math/math.ts";
import {isClient, isServer} from "../../configs/RuntimeConfig.ts";
import {World} from "../../world/World.ts";
import {Entity} from "../Entity.ts";
import {ProjectileEntity} from "./ProjectileEntity.ts";
import {Vec2} from "../../utils/math/Vec2.ts";
import {ParticleEffects} from "../../effect/particle/ParticleEffects.ts";

export class MagneticTorpedoEntity extends ProjectileEntity {
    private static readonly hitEntities = new WeakMap<Entity, number>();

    private triggered: boolean = false;

    public hitEntity: Entity | null = null;
    public relativeYaw: number | null = null;
    public hitOffset: Vec2 | null = null;

    private countdown: number;
    private readonly power: number;

    public constructor(
        type: EntityType<MagneticTorpedoEntity>,
        world: World,
        owner: Entity | null,
        damage: number,
        power: number,
        countdown: number = 60,
    ) {
        super(type, world, owner, damage);
        this.power = power;
        this.countdown = countdown;
    }

    public override tick() {
        // 未命中
        if (!this.triggered) {
            super.tick();
            if (isServer) return;
            this.getWorld().addParticle(ParticleEffects.TRAJECTORY, this.prevX, this.prevY, 1);
            return;
        }

        // 倒计时
        if (this.countdown === 0) {
            this.explode();
            return;
        }
        this.countdown--;

        if (!this.hitOffset) {
            const pos = this.positionRef;
            const velocity = this.velocityRef;
            this.setPosition(pos.x + velocity.x, pos.y + velocity.y);
            return;
        }

        // 命中方块
        if (!this.hitEntity) {
            if (isClient) return;
            this.setPositionByVec(this.hitOffset);
            return;
        }

        // 目标失效
        if (this.hitEntity.isRemoved()) {
            MagneticTorpedoEntity.hitEntities.delete(this.hitEntity);
            const random = this.getWorld().randoms.bullet;
            this.hitEntity = null;
            this.hitOffset = null;
            this.setVelocity(random.rangeFloat(-1, 1), random.rangeFloat(-1, 1));
            return;
        }

        // 吸附目标
        if (isClient) return;
        const targetPos = this.hitEntity.positionRef;
        this.setPositionByVec(targetPos);
    }

    protected override onEntityHit(hitResult: EntityHitResult): void {
        this.triggered = true;
        const hit = hitResult.entity;
        this.hitEntity = hit;
        hit.takeDamage(
            this.getWorld().getDamageSources().projectile(this, this.getOwner()),
            this.getHitDamage()
        );
        this.relativeYaw = wrapRadians(this.getYaw() - hit.getYaw());

        const targetPos = hit.positionRef;
        const targetYaw = hit.getYaw();
        const collisionPos = hitResult.pos.equals(targetPos) ? this.positionRef : hitResult.pos;

        const offsetX = collisionPos.x - targetPos.x;
        const offsetY = collisionPos.y - targetPos.y;

        const cos = Math.cos(-targetYaw);
        const sin = Math.sin(-targetYaw);

        const localOffsetX = offsetX * cos - offsetY * sin;
        const localOffsetY = offsetX * sin + offsetY * cos;

        this.hitOffset = new Vec2(localOffsetX, localOffsetY);
        this.setVelocity(0, 0);

        if (isClient) return;
        const count = MagneticTorpedoEntity.hitEntities.get(hit) ?? 0;
        MagneticTorpedoEntity.hitEntities.set(hit, count + 1);
        (this.getWorld() as ServerWorld).spawnRawParticle(
            collisionPos.x, collisionPos.y, 1, 1,
            6, 1.2, 20, 3, '#a8cbff'
        );
    }

    protected override onBlockHit(hitResult: BlockHitResult) {
        this.triggered = true;
        this.hitOffset = hitResult.pos;
        this.setVelocity(0, 0);

        if (isClient) return;
        (this.getWorld() as ServerWorld).spawnRawParticle(
            hitResult.pos.x, hitResult.pos.y, 1, 1,
            6, 1.2, 20, 3, '#a8cbff'
        );
    }

    private explode(): void {
        let power = this.power;
        if (this.hitEntity) {
            const count = MagneticTorpedoEntity.hitEntities.get(this.hitEntity) ?? 0;
            if (count === 0) MagneticTorpedoEntity.hitEntities.delete(this.hitEntity);
            else MagneticTorpedoEntity.hitEntities.set(this.hitEntity, count - 1);

            power += count * 0.8;
        }

        if (isClient) {
            this.discard();
            return;
        }

        const offset = this.hitEntity && this.hitOffset ?
            MagneticTorpedoEntity.getExploreOffset(this.hitEntity.positionRef, this.hitEntity.getYaw(), this.hitOffset) :
            this.positionRef;
        this.getWorld().createExplosion(
            this,
            null,
            offset.x, offset.y,
            power
        );
        this.discard();
    }

    protected override onDiscard() {
        super.onDiscard();
        this.hitEntity = null;
        this.hitOffset = null;
    }

    public getCountDown(): number {
        return this.countdown;
    }

    public static getExploreOffset(targetPos: Vec2, targetYaw: number, hitOffset: Vec2) {
        const cos = Math.cos(targetYaw);
        const sin = Math.sin(targetYaw);

        const worldOffsetX = hitOffset.x * cos - hitOffset.y * sin;
        const worldOffsetY = hitOffset.x * sin + hitOffset.y * cos;
        return new Vec2(targetPos.x + worldOffsetX, targetPos.y + worldOffsetY);
    }
}
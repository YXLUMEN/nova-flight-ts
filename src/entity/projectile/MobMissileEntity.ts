import {type Vec2} from "../../utils/math/Vec2.ts";
import type {MutVec2} from "../../utils/math/MutVec2.ts";
import type {EntityType} from "../EntityType.ts";
import type {Entity} from "../Entity.ts";
import {getNearestEntityByVec} from "../../utils/math/collide.ts";
import {MissileEntity} from "./MissileEntity.ts";
import {World} from "../../world/World.ts";
import {DecoyEntity} from "../DecoyEntity.ts";
import {BallisticsUtils} from "../../utils/math/BallisticsUtils.ts";
import {BlockCollision} from "../../world/collision/BlockCollision.ts";
import {EntityPredicates} from "../../world/predicate/EntityPredicates.ts";
import {SoundEvents} from "../../sound/SoundEvents.ts";
import {ExplosiveBuilder} from "../../world/element/explosion/ExplosiveBuilder.ts";

export class MobMissileEntity extends MissileEntity {
    private static readonly MOB_EXPLOSION = new ExplosiveBuilder()
        .sound(SoundEvents.MISSILE_EXPLOSION)
        .filter()
        .withFiler(EntityPredicates.ONLY_PLAYER);

    protected override maxRelockCooldown = 15;
    protected override driftSpeed = 1.4;
    protected override trackingSpeed = 2;

    protected override igniteDelayTicks = 25;
    protected override lockDelayTicks = 40;
    protected override maxLifetimeTicks = 220;

    protected override turnRate = Math.PI / 24;

    public constructor(type: EntityType<MobMissileEntity>, world: World, owner: Entity, driftAngle: number) {
        super(type, world, owner, driftAngle, 5, undefined, MobMissileEntity.MOB_EXPLOSION);
    }

    protected override track(movement: Vec2) {
        super.move(movement);
    }

    protected override adjustBlockCollision(movement: MutVec2): MutVec2 {
        const map = this.getWorld().getMap();
        const collision = BlockCollision.fastCollision(map, this.getBoundingBox(), movement);
        if (collision) {
            this.discard();
            this.explode();
            return movement.multiply(0);
        }

        return movement;
    }

    protected override predictInterceptYaw(pos: Vec2, targetPos: Vec2, targetVel: Vec2): number {
        return BallisticsUtils.getLeadYaw(pos, targetPos, targetVel, this.trackingSpeed);
    }

    public shouldApplyDecoy(): boolean {
        return (this.age & 7) === 0 && !(this.target instanceof DecoyEntity);
    }

    public override applyDecoy(): void {
        if (!this.shouldApplyDecoy()) return;

        const decoyEntities = DecoyEntity.Entities;
        if (decoyEntities.size <= 0) return;

        const rand = this.getWorld().randoms.battle.nextFloat();
        if (rand < 0.2) {
            this.relockCooldown = 40;
            this.target = null;
            return;
        }
        if (rand < 0.8) {
            this.relockCooldown = 100;
            this.target = getNearestEntityByVec(this.positionRef, decoyEntities);
        }
    }

    protected override acquireTarget(): Entity | null {
        const players = this.getWorld().getPlayers();
        return getNearestEntityByVec(this.positionRef, players, EntityPredicates.CAN_DAMAGE);
    }

    public override moveOrInterpolateTo(pos?: Vec2, yaw?: number) {
        const handler = this.getInterpolation();
        if (!handler) {
            super.moveOrInterpolateTo(pos, yaw);
            return;
        }
        handler.interpolateTo(
            pos ?? handler.position(),
            yaw ?? handler.yaw()
        );
    }
}
import type {World} from "../../world/World.ts";
import type {EntitySpawnS2CPacket} from "../../network/packet/s2c/EntitySpawnS2CPacket.ts";
import type {EntityType} from "../../entity/EntityType.ts";
import {MutVec2} from "../../utils/math/MutVec2.ts";
import {ItemCooldownManager} from "../../item/ItemCooldownManager.ts";
import {PlayerEntity} from "../../entity/player/PlayerEntity.ts";

export class RemotePlayerEntity extends PlayerEntity {
    private readonly clientVelocity = MutVec2.zero();
    private velocityLerpDivisor: number = 0;

    declare protected readonly techTree: null;

    public constructor(type: EntityType<PlayerEntity>, world: World) {
        super(type, world, ItemCooldownManager);
    }

    public override takeDamage(): boolean {
        return true;
    }

    public override aiStep() {
        if (this.isInterpolating()) {
            this.getInterpolation()!.interpolate();
        }

        if (this.velocityLerpDivisor > 0) {
            const velocity = this.velocityRef;
            const vx = (this.clientVelocity.x - velocity.x) / this.velocityLerpDivisor;
            const vy = (this.clientVelocity.y - velocity.y) / this.velocityLerpDivisor;
            velocity.add(vx, vy);

            this.velocityLerpDivisor--;
        }
        this.velocityRef.multiply(0.9);

        this.tickCramming();
    }

    public override setVelocityClient(x: number, y: number) {
        this.clientVelocity.set(x, y);
        this.velocityLerpDivisor = this.getType().trackTickInterval+1;
    }

    public override onSpawnPacket(packet: EntitySpawnS2CPacket) {
        super.onSpawnPacket(packet);
        this.resetPrevious();
    }
}
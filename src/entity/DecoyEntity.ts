import type {EntityType} from "./EntityType.ts";
import type {Ownable} from "./Ownable.ts";
import {isClient} from "../configs/RuntimeConfig.ts";
import {Entity} from "./Entity.ts";
import {World} from "../world/World.ts";
import {EntitySpawnS2CPacket} from "../network/packet/s2c/EntitySpawnS2CPacket.ts";
import {ParticleEffects} from "../effect/particle/ParticleEffects.ts";

export class DecoyEntity extends Entity implements Ownable {
    public static readonly Entities = new Set<DecoyEntity>();

    private readonly life: number;
    private owner: Entity | null = null;

    public constructor(type: EntityType<DecoyEntity>, world: World, owner: Entity | null = null) {
        super(type, world);
        this.owner = owner;
        this.life = world.randoms.entity.nextInt(120, 160);
        DecoyEntity.Entities.add(this);
    }

    public override tick() {
        super.tick();

        if (this.age >= this.life) {
            this.discard();
            return;
        }

        if (isClient && (this.age & 1) === 0) {
            this.getWorld().addParticleVec(
                ParticleEffects.DECOY_FLASH,
                this.positionRef,
                1,
            );
        }

        const yaw = this.getYaw();
        const velocity = this.velocityRef;
        this.updateVelocity(0.05, Math.cos(yaw), Math.sin(yaw));
        this.move(velocity);
        velocity.multiply(0.98);

        this.clampPosition();
    }

    public override onDiscard() {
        super.onDiscard();
        DecoyEntity.Entities.delete(this);
    }

    public getOwner(): Entity | null {
        return this.owner;
    }

    protected override getMapOffsetX(): number {
        return World.MAX_X_CROSS;
    }

    protected override getMapOffsetY(): number {
        return World.MAX_Y_CROSS;
    }

    protected override onOutOfBounds() {
        this.discard();
    }

    public override canHitByProjectile(): boolean {
        return false;
    }

    public override createSpawnPacket(): EntitySpawnS2CPacket {
        return EntitySpawnS2CPacket.create(this, this.getOwner()?.getId());
    }

    public override onSpawnPacket(packet: EntitySpawnS2CPacket) {
        super.onSpawnPacket(packet);
        this.setVelocity(packet.velocityX, packet.velocityY);
        this.owner = this.getWorld().getEntityById(packet.entityData);
    }

    public override onDataTrackerUpdate(): void {
    }

    public override onTrackedDataSet(): void {
    }

    protected override defineSyncedData(): void {
    }

    public override shouldSave(): boolean {
        return false;
    }
}
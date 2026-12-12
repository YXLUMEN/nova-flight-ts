import type {Ownable} from "./Ownable.ts";
import type {LivingEntity} from "./LivingEntity.ts";
import type {TrackedData} from "./data/TrackedData.ts";
import type {EntityType} from "./EntityType.ts";
import type {ServerWorld} from "../server/ServerWorld.ts";
import type {DataTrackerBuilder, DataTrackerSerializedEntry} from "./data/DataTracker.ts";
import type {NbtCompound} from "../nbt/element/NbtCompound.ts";
import {squareDistVec2} from "../utils/math/math.ts";
import {spawnFancyLaserByVec} from "../utils/render/LaserFx.ts";
import {Entity} from "./Entity.ts";
import {World} from "../world/World.ts";
import {BallisticsUtils} from "../utils/math/BallisticsUtils.ts";
import {EntityPredicates} from "../world/predicate/EntityPredicates.ts";
import {ProjectileEntity} from "./projectile/ProjectileEntity.ts";
import {ParticleEffects} from "../effect/particle/ParticleEffects.ts";
import {OwnCompound} from "./compound/OwnCompound.ts";

export class ADSEntity extends Entity implements Ownable {
    private static readonly RADIUS = 256 * 256;
    public readonly own: OwnCompound;

    public constructor(type: EntityType<ADSEntity>, world: World, owner: LivingEntity | null = null) {
        super(type, world);
        this.own = new OwnCompound(owner);
        this.own.setOwner(owner);
    }

    public override tick() {
        super.tick();

        if ((this.age & 7) !== 0) return;
        const world = this.getWorld() as ServerWorld;
        if (world.isClient) return;

        const selfPos = this.positionRef;
        const box = this.getBoundingBox().expandAll(256);
        const entities = world.searchOtherEntities(this, box, EntityPredicates.defense(null)) as Generator<ProjectileEntity>;
        const source = world.getDamageSources().generic();

        let intercepted = 0;
        for (const projectile of entities) {
            const projPos = projectile.positionRef;
            if (squareDistVec2(projPos, selfPos) > ADSEntity.RADIUS ||
                !BallisticsUtils.isViableThreat(projPos, projectile.velocityRef, selfPos)
            ) continue;

            spawnFancyLaserByVec(world, selfPos, projPos, '#A6FFE380');
            world.spawnParticle(ParticleEffects.DECOY_FLASH, projPos, 4);
            projectile.onIntercept(10, source);
            if (intercepted++ >= 5) break;
        }
    }

    public getOwner(): Entity | null {
        return this.own.getOwner(this.getWorld());
    }

    public onDataTrackerUpdate(_entries: DataTrackerSerializedEntry<any>[]): void {
    }

    public onTrackedDataSet(_data: TrackedData<any>): void {
    }

    protected defineSyncedData(_builder: DataTrackerBuilder): void {
    }

    public override writeNBT(nbt: NbtCompound): NbtCompound {
        super.writeNBT(nbt);
        this.own.writeNBT(nbt);
        return nbt;
    }

    public override readNBT(nbt: NbtCompound) {
        super.readNBT(nbt);
        this.own.readNBT(nbt);
    }
}
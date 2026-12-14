import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import type {World} from "../../world/World.ts";
import type {EntityType} from "../EntityType.ts";
import type {Random} from "../../utils/math/random/Random.ts";
import {MobEntity} from "./MobEntity.ts";
import {EntityAttributes} from "../attribute/EntityAttributes.ts";
import {StatusEffects} from "../effect/StatusEffects.ts";
import {EntityTypes} from "../EntityTypes.ts";
import {MobMissileEntity} from "../projectile/MobMissileEntity.ts";

export class MissileEnemyEntity extends MobEntity {
    private readonly random: Random;
    private cooldown = 0;

    public constructor(type: EntityType<MissileEnemyEntity>, world: World) {
        super(type, world, 12);
        this.random = world.randoms.entity.split();
        this.cooldown = this.random.nextInt(200, 400);
    }

    public override createLivingAttributes() {
        return super.createLivingAttributes()
            .addWithBaseValue(EntityAttributes.GENERIC_MAX_HEALTH, 16)
            .addWithBaseValue(EntityAttributes.GENERIC_ATTACK_DAMAGE, 4);
    }

    public override tick() {
        super.tick();

        const world = this.getWorld() as ServerWorld;
        if (world.isClient) return;

        if (world.empBurst > 0 || this.hasStatusEffect(StatusEffects.EMC_STATUS)) return;
        if (this.cooldown-- > 0) return;
        this.cooldown = this.random.nextInt(500, 700);

        const pos = this.positionRef;
        const yaw = this.getYaw();
        const missile = new MobMissileEntity(EntityTypes.MOB_MISSILE_ENTITY, world, this, yaw);
        missile.color.color = '#ff7777';
        missile.setPosition(pos.x, pos.y);
        missile.setYaw(yaw);
        world.spawnEntity(missile);
    }

    public override isRangedAttacker(): boolean {
        return true;
    }

    public override writeNBT(nbt: NbtCompound): NbtCompound {
        nbt.setInt16('missile_cooldown', this.cooldown);
        return super.writeNBT(nbt);
    }

    public override readNBT(nbt: NbtCompound): void {
        this.cooldown = nbt.getInt16('missile_cooldown', 200);
        super.readNBT(nbt);
    }

    protected override changeColor() {
        this.color.color = '#ff6b6b';
    }
}
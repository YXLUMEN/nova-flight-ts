import type {WorldMutation} from "./WorldMutation.ts";
import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {Entity} from "../../entity/Entity.ts";
import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import type {ClientWorld} from "../../client/ClientWorld.ts";
import type {MutationType} from "./MutationType.ts";
import {FancyEmpBurst} from "../../effect/FancyEmpBurst.ts";
import {AABB} from "../../utils/math/AABB.ts";
import {EntityPredicates} from "../predicate/EntityPredicates.ts";
import {ProjectileEntity} from "../../entity/projectile/ProjectileEntity.ts";
import {LivingEntity} from "../../entity/LivingEntity.ts";
import {StatusEffectInstance} from "../../entity/effect/StatusEffectInstance.ts";
import {StatusEffects} from "../../entity/effect/StatusEffects.ts";
import {SoundEvents} from "../../sound/SoundEvents.ts";
import {Vec2} from "../../utils/math/Vec2.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";
import {Mutations} from "./Mutations.ts";
import {EMPBurst} from "../../effect/EMPBurst.ts";

export class Emp implements WorldMutation {
    public static readonly CODEC: PacketCodec<Emp> = PacketCodecs.adapt3(
        PacketCodecs.DOUBLE,
        val => val.x,
        PacketCodecs.DOUBLE,
        val => val.y,
        PacketCodecs.VAR_UINT,
        val => val.radius,
        (v1, v2, v3) => new Emp(null, v1, v2, v3)
    );

    private readonly attacker: Entity | null;
    private readonly x: number;
    private readonly y: number;
    private readonly radius: number;
    private readonly duration: number;
    private readonly damage: number;

    public constructor(
        attacker: Entity | null,
        x: number, y: number,
        radius: number,
        duration: number = 40,
        damage: number = 0,
    ) {
        this.attacker = attacker;
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.duration = duration;
        this.damage = damage;
    }

    public static create(
        attacker: Entity | null,
        pos: Vec2,
        radius: number,
        duration?: number,
        damage?: number,
    ) {
        return new Emp(
            attacker,
            pos.x, pos.y,
            radius,
            duration,
            damage
        );
    }

    public type(): MutationType<Emp> {
        return Mutations.EMP;
    }

    public apply(world: ServerWorld) {
        const box = AABB.fromCenter(this.x, this.y, this.radius, this.radius);
        const search = world.searchOtherEntities(
            this.attacker,
            box,
            EntityPredicates.inRange(this.x, this.y, this.radius)
        );

        const source = world.getDamageSources().arc(this.attacker);
        for (const entity of search) {
            if (entity instanceof ProjectileEntity) {
                if (entity.getOwner() !== this.attacker) entity.onIntercept(5, source);
                continue;
            }
            if (entity instanceof LivingEntity) {
                entity.addStatusEffect(new StatusEffectInstance(StatusEffects.EMC_STATUS, this.duration, 1), this.attacker);
                entity.takeDamage(source, this.damage);
            }
        }
    }

    public applyClient(world: ClientWorld) {
        world.playSound(this.attacker, SoundEvents.EMP_BURST, 0.8);
        // 暂时这样,以免掉帧太严重,未来做成开关
        const emp = this.radius < 256 ?
            new FancyEmpBurst(
                new Vec2(this.x, this.y),
                this.radius,
                world.visualRandom.next(),
            ) : new EMPBurst(
                new Vec2(this.x, this.y),
                this.radius,
            );
        world.addEffect(this.attacker, emp);
    }
}
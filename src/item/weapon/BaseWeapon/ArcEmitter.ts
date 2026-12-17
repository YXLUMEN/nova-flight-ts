import type {World} from "../../../world/World.ts";
import type {EntityDist} from "../../../type/types.ts";
import type {Entity} from "../../../entity/Entity.ts";
import type {ServerWorld} from "../../../server/ServerWorld.ts";
import type {ItemStack} from "../../ItemStack.ts";
import {randInt, wrapRadians} from "../../../utils/math/math.ts";
import {sectorBounds} from "../../../utils/math/collide.ts";
import {BaseWeapon} from "./BaseWeapon.ts";
import {DataComponents} from "../../../component/DataComponents.ts";
import {ArcEffect} from "../../../effect/ArcEffect.ts";
import {SoundEvents} from "../../../sound/SoundEvents.ts";
import {EntityPredicates} from "../../../world/predicate/EntityPredicates.ts";

export class ArcEmitter extends BaseWeapon {
    protected override onFire(stack: ItemStack, world: ServerWorld, attacker: Entity): void {
        const pos = attacker.positionRef;
        const yaw = attacker.getYaw();
        const {x, y} = pos;

        // 54
        const angle = 0.94247;
        const radius = stack.getOr(DataComponents.ATTACK_RANGE, 256);
        const range = radius * radius;
        const box = sectorBounds(x, y, radius, yaw, angle);
        const search = world.searchOtherEntities(attacker, box, EntityPredicates.ONLY_LIVING);

        const candidates: EntityDist<Entity>[] = [];
        for (const entity of search) {
            const entityPos = entity.positionRef;
            const dx = entityPos.x - x;
            const dy = entityPos.y - y;
            const distSq = dx * dx + dy * dy;

            if (distSq > range) continue;

            const angleToMob = Math.atan2(dy, dx);
            const diff = wrapRadians(angleToMob - yaw);

            // 54
            if (Math.abs(diff) <= angle) {
                candidates.push({entity, distSq});
            }
        }

        if (candidates.length === 0) {
            this.randomArc(world, x, y, yaw);
            return;
        }

        candidates.sort((a, b) => a.distSq - b.distSq);

        const random = stack.getRandom(world);
        const maxDamage = Math.ceil(stack.getOr(DataComponents.ATTACK_DAMAGE, 10));
        const damage = random.nextInt(1, maxDamage);
        const damageSource = world.getDamageSources().arc(attacker);
        const maxTarget = Math.min(6, candidates.length);

        for (let i = 0; i < maxTarget; i++) {
            const entity = candidates[i].entity;
            const target = entity.positionRef;

            entity.takeDamage(damageSource, damage);
            world.spawnVisual(null, new ArcEffect(
                x, y,
                target.x, target.y,
                5, 2,
                '#5d9cff',
                1, 16
            ));
        }
    }

    public override onStartFire(_stack: ItemStack, world: World, attacker: Entity) {
        world.playLoopSound(attacker, SoundEvents.ARC_LOOP, 0.4);
    }

    public override onEndFire(_stack: ItemStack, world: World, attacker: Entity) {
        world.stopLoopSound(attacker, SoundEvents.ARC_LOOP);
    }

    private randomArc(world: ServerWorld, x: number, y: number, yaw: number) {
        // 在 ±60° 内随机偏移
        const offset = yaw + (Math.random() - 0.5) * Math.PI / 1.5;
        const length = randInt(48, 112); // 48～112 像素

        const endX = x + Math.cos(offset) * length;
        const endY = y + Math.sin(offset) * length;

        world.spawnVisual(null, new ArcEffect(
            x, y,
            endX, endY,
            4, 1,
            '#5d9cff',
            1, 12
        ));
    }

    public override getUiColor(): string {
        return '#86b4ff';
    }

    protected override getMuzzleParticles(): number {
        return 0;
    }
}
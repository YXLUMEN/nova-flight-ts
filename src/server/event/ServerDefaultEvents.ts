import type {ServerWorld} from "../ServerWorld.ts";
import {BossEntity} from "../../entity/mob/BossEntity.ts";
import {EntityTypes} from "../../entity/EntityTypes.ts";
import {World} from "../../world/World.ts";
import {SpawnMarkerEntity} from "../../entity/SpawnMarkerEntity.ts";
import {appEvent} from "../../event/EventBus.ts";
import {ServerPlayerEntity} from "../entity/ServerPlayerEntity.ts";
import {StatusEffects} from "../../entity/effect/StatusEffects.ts";
import {StatusEffectInstance} from "../../entity/effect/StatusEffectInstance.ts";
import {DamageTypeTags} from "../../registry/tag/DamageTypeTags.ts";
import {Items} from "../../item/Items.ts";
import type {PhaseLasers} from "../../item/weapon/PhaseLasers.ts";
import {Techs} from "../../world/tech/Techs.ts";
import type {Explosion} from "../../world/element/explosion/Explosion.ts";
import {DamageTypes} from "../../entity/damage/DamageTypes.ts";
import {BaseBossEntity} from "../../entity/mob/BaseBossEntity.ts";
import {ExplosionTag} from "../../world/element/explosion/ExplosionConfigs.ts";
import {DevourerBoss} from "../../entity/mob/DevourerBoss.ts";
import {EntityDamageS2CPacket} from "../../network/packet/s2c/EntityDamageS2CPacket.ts";
import {ExplosiveBuilder} from "../../world/element/explosion/ExplosiveBuilder.ts";
import {ExplosionEntity} from "../../entity/ExplosionEntity.ts";
import {StageChangeS2CPacket} from "../../network/packet/s2c/StageChangeS2CPacket.ts";
import {EntityAttributes} from "../../entity/attribute/EntityAttributes.ts";

export class ServerDefaultEvents {
    public static registerEvent() {
        appEvent.on('entity:mob:damage', ({mob, damageSource}) => {
            const attacker = damageSource.getAttacker();
            if (!attacker?.isPlayer()) return;

            if (!damageSource.isIn(DamageTypeTags.NOT_TRIGGER_EROSION)) {
                const techTree = attacker.getTechs();
                if (!techTree.isUnlocked(Techs.ARMOR_EROSION)) return;

                if (techTree.isUnlocked(Techs.GRAY)) {
                    const effect = mob.getStatusEffect(StatusEffects.EROSION);
                    if (effect) {
                        const amplifier = Math.min(10, effect.amplifier() + 1);
                        mob.addStatusEffect(new StatusEffectInstance(StatusEffects.EROSION, 400, amplifier), attacker);
                    }
                }
                mob.addStatusEffect(new StatusEffectInstance(StatusEffects.EROSION, 400, 1), attacker);
            }

            if (damageSource.isOf(DamageTypes.ARC) && attacker.getTechs().isUnlocked(Techs.STATIC_ELECTRICITY)) {
                mob.addStatusEffect(new StatusEffectInstance(StatusEffects.EMC_STATUS, 40, 0), attacker);
            }
        });

        appEvent.on('entity:mob:killed', ({mob, damageSource}) => {
            const player = damageSource.getAttacker();
            if (!(player instanceof ServerPlayerEntity)) return;

            const techTree = player.getTechs();
            if (!damageSource.isIn(DamageTypeTags.NOT_GAIN_SCORE)) {
                player.addScore(mob.getWorth());
            }

            if (damageSource.isIn(DamageTypeTags.REPLY_LASER) && techTree.isUnlocked(Techs.ENERGY_RECOVERY)) {
                const laser = Items.PHASE_LASERS as PhaseLasers;
                const stack = player.getItem(laser);
                if (stack && stack.isAvailable()) {
                    laser.setCooldown(stack, laser.getCooldown(stack) - 25);
                    player.syncStack(stack);
                }
            }

            if (techTree.isUnlocked(Techs.EMERGENCY_REPAIR)) {
                if (mob.getWorld().randoms.battle.nextBool(0.15)) {
                    const heal = 2 + Math.ceil(player.getMaxHealth() * 0.01);
                    player.heal(heal);
                }
            }
        });

        const spawnBoss = (world: ServerWorld, boss: BossEntity) => {
            const mark = new SpawnMarkerEntity(EntityTypes.SPAWN_MARK_ENTITY, world, boss, true, 80);
            mark.setPositionByVec(boss.positionRef);
            const explosion = new ExplosionEntity(EntityTypes.EXPLOSION_ENTITY, world, 80);
            explosion.setPositionByVec(boss.positionRef);

            world.spawnEntity(mark);
            world.spawnEntity(explosion);
        };

        appEvent.on('entity:boss:killed', event => {
            const world = event.world as ServerWorld;
            world.stage.resume();

            if (!event.boss) {
                world.stage.nextPhase();
                return;
            }

            const bossPhase = () => {
                if (BossEntity.hasBoss) return;
                const stage = world.stage;

                if (!stage.trySetPhase('P6')) {
                    world.schedule(160, bossPhase);
                    return;
                }

                const diff = world.getDifficulty();
                const maxKillTimes = 60 * Math.min(diff, 4);
                let boss: BossEntity;
                if (stage.getCtx(world).rng.nextBool(0.5)) {
                    boss = new BaseBossEntity(EntityTypes.BASE_BOSS_ENTITY, world, 64, maxKillTimes);
                } else {
                    boss = new DevourerBoss(EntityTypes.DEVOURER_BOSS_ENTITY, world, 96, maxKillTimes);
                    stage.pause();
                }
                const attr = boss.getAttributeInstance(EntityAttributes.GENERIC_MAX_HEALTH);
                if (attr) {
                    const base = attr.getValue();
                    attr.setBaseValue(Math.floor(base * diff * 0.5));
                }

                boss.setPosition(World.MAP_WIDTH / 2, 64);
                spawnBoss(world, boss);
            }

            world.schedule(360, bossPhase);

            const difficulty = world.getDifficulty();
            if (difficulty > 0) {
                world.setDifficulty(difficulty + 1);
            }

            if (world.stage.getCurrentName() === 'P6') {
                world.stage.nextPhase();
            }
        });

        appEvent.on('world:emp_burst', ({entity, duration}) => {
            if (entity instanceof ServerPlayerEntity && entity.getTechs().isUnlocked(Techs.ELE_OSCILLATION)) {
                entity.getWorld().empBurst = duration;
            }
        });

        appEvent.on('world:stage:enter', ({world, name}) => {
            if (name === 'P6') {
                if (BossEntity.hasBoss) return;
                world.schedule(10, () => {
                    if (BossEntity.hasBoss) return;

                    const boss = new BaseBossEntity(EntityTypes.BASE_BOSS_ENTITY, world, 64);
                    boss.setPosition(World.MAP_WIDTH / 2, 64);
                    spawnBoss(world as ServerWorld, boss);
                });
            }

            world.sendPacket(new StageChangeS2CPacket(name));
        });

        appEvent.on('world:explosion', ({world, explosion}) => {
            const effect = explosion.getConfigs().tag;
            if (effect !== ExplosionTag.TRIGGERED) {
                this.serialWarhead(world, explosion);
            }
        });

        appEvent.on('entity:player:damage', event => {
            const {player, origin, remain, source} = event;
            const world = player.getWorld();
            const tech = player.getTechs();

            // 触发emp
            if (origin <= 0) return;
            const emp = Items.EMP_WEAPON;
            const stack = player.getInventory().searchItem(Items.EMP_WEAPON);
            const empReady = !stack.isEmpty() && emp.canFire(stack);

            if (empReady && tech.isUnlocked(Techs.ELECTRICAL_SURGES)) {
                const cd = emp.getMaxCooldown(stack) * 0.5;
                emp.tryFire(stack, world, player);
                emp.setCooldown(stack, cd);
            }

            if (remain <= 0) return;
            // emp免伤
            if (empReady && tech.isUnlocked(Techs.ELE_SHIELD)) {
                emp.tryFire(stack, world, player);

                world.sendPacket(EntityDamageS2CPacket.create(
                    player.getId(),
                    player.positionRef,
                    remain,
                    '#979797'
                ));
                event.cancel();
                return;
            }

            player.setHealth(player.getHealth() - remain);
            player.setShieldAmount(player.getShieldAmount() - remain);

            for (const effect of player.getStatusEffects()) {
                effect.onEntityDamage(player, source, remain);
            }
            if (player.isDead()) player.onDeath(source);

            world.sendPacket(EntityDamageS2CPacket.create(player.getId(), player.positionRef, remain));
        });
    }

    private static serialWarhead(world: ServerWorld, explosion: Explosion) {
        const damageSource = explosion.getDamageSource();
        const attacker = damageSource.getAttacker();

        if (!attacker || !attacker.isPlayer()) return;
        if (!attacker.getTechs().isUnlocked(Techs.SERIAL_WARHEAD)) return;

        let count = 0;
        const margin = (explosion.getVisual().radius) / 3;
        const configs = ExplosiveBuilder.from(explosion.getConfigs())
            .tag(ExplosionTag.TRIGGERED)
            .mute()
            .build();

        const yaw = explosion.getSource()?.getYaw();
        const schedule = world.scheduleInterval(0.1, () => {
            if (count++ >= 2) {
                schedule.cancel();
                return;
            }

            if (yaw === undefined) {
                world.createExplosion(
                    explosion.getSource(),
                    damageSource,
                    explosion.getX(),
                    explosion.getY(),
                    explosion.getPower(),
                    configs,
                    explosion.getVisual()
                );
                return;
            }

            const x = explosion.getX() + Math.cos(yaw) * margin * count;
            const y = explosion.getY() + Math.sin(yaw) * margin * count;
            world.createExplosion(explosion.getSource(), damageSource, x, y, explosion.getPower(), configs, explosion.getVisual());
        });
    }
}

import type {EntityType} from "../../../entity/EntityType.ts";
import type {EntityRenderer} from "./EntityRenderer.ts";
import type {Entity} from "../../../entity/Entity.ts";
import {EntityTypes} from "../../../entity/EntityTypes.ts";
import {BaseEnemyRender} from "./BaseEnemyRender.ts";
import {GunEnemyEntityRender} from "./GunEnemyEntityRender.ts";
import {BulletEntityRender} from "./BulletEntityRender.ts";
import {PlayerEntityRender} from "./PlayerEntityRender.ts";
import {BossEntityRender} from "./BossEntityRender.ts";
import {MiniGunEnemyEntityRender} from "./MiniGunEnemyEntityRender.ts";
import {MissileEntityRender} from "./MissileEntityRender.ts";
import {RocketEntityRender} from "./RocketEntityRender.ts";
import {SpawnMarkerEntityRender} from "./SpawnMarkerEntityRender.ts";
import {DecoyEntityRender} from "./DecoyEntityRender.ts";
import {MissileEnemyEntityRender} from "./MissileEnemyEntityRender.ts";
import {CIWSBulletEntityRender} from "./CIWSBulletEntityRender.ts";
import {ADSEntityRender} from "./ADSEntityRender.ts";
import {FastBulletEntityRender} from "./FastBulletEntityRender.ts";
import {ExplodeBulletEntityRender} from "./ExplodeBulletEntityRender.ts";
import {CloudLightningEntityRender} from "./CloudLightningEntityRender.ts";
import {ExplosionEntityRender} from "./ExplosionEntityRender.ts";
import {TargetDroneEntityRender} from "./TargetDroneEntityRender.ts";
import {MagneticTorpedoEntityRender} from "./MagneticTorpedoEntityRender.ts";
import {DevourerBossRender} from "./DevourerBossRender.ts";
import {TrailblazerEntityRender} from "./TrailblazerEntityRender.ts";
import {DefaultEntityRender} from "./DefaultEntityRender.ts";
import {Registries} from "../../../registry/Registries.ts";

export class EntityRenderers {
    private static readonly RENDERERS: Map<EntityType<Entity>, EntityRenderer<Entity>> = new Map();

    public static getRenderer<T extends Entity>(entity: T): EntityRenderer<T> {
        return this.RENDERERS.get(entity.getType())!;
    }

    public static clearCache() {
        for (const render of this.RENDERERS.values()) {
            render.clearCache?.();
        }
    }

    public static registryRenders(): void {
        const baseEnemy = new BaseEnemyRender();
        const bullet = new BulletEntityRender();
        const fastBullet = new FastBulletEntityRender();
        const rocket = new RocketEntityRender();
        const missile = new MissileEntityRender();
        const boss = new BossEntityRender();

        this.register(EntityTypes.BASE_ENEMY, baseEnemy);
        this.register(EntityTypes.TANK_ENEMY_ENTITY, baseEnemy);
        this.register(EntityTypes.BASE_BOSS_ENTITY, boss);
        // this.register(EntityTypes.TNT_BOSS_ENTITY, boss);
        this.register(EntityTypes.GUN_ENEMY_ENTITY, new GunEnemyEntityRender());
        this.register(EntityTypes.MINIGUN_ENEMY_ENTITY, new MiniGunEnemyEntityRender());
        this.register(EntityTypes.BULLET_ENTITY, bullet);
        this.register(EntityTypes.ENEMY_BULLET_ENTITY, bullet);
        this.register(EntityTypes.FAST_BULLET_ENTITY, fastBullet);
        this.register(EntityTypes.MINI_BULLET_ENTITY, fastBullet);
        this.register(EntityTypes.KINETIC_ARTILLERY_ENTITY, fastBullet);
        this.register(EntityTypes.EXPLODE_BULLET_ENTITY, new ExplodeBulletEntityRender());
        this.register(EntityTypes.PLAYER, new PlayerEntityRender());
        this.register(EntityTypes.ROCKET_ENTITY, rocket);
        this.register(EntityTypes.MISSILE_ENTITY, missile);
        this.register(EntityTypes.MOB_MISSILE_ENTITY, missile);
        this.register(EntityTypes.TORPEDO_ENTITY, missile);
        this.register(EntityTypes.SPAWN_MARK_ENTITY, new SpawnMarkerEntityRender());
        this.register(EntityTypes.DECOY_ENTITY, new DecoyEntityRender());
        this.register(EntityTypes.MISSILE_ENEMY_ENTITY, new MissileEnemyEntityRender());
        this.register(EntityTypes.CIWS_BULLET_ENTITY, new CIWSBulletEntityRender());
        this.register(EntityTypes.ADS_ENTITY, new ADSEntityRender());
        this.register(EntityTypes.CLOUD_LIGHTNING_ENTITY, new CloudLightningEntityRender());
        this.register(EntityTypes.EXPLOSION_ENTITY, new ExplosionEntityRender());
        this.register(EntityTypes.TARGET_DRONE, new TargetDroneEntityRender());
        this.register(EntityTypes.MAGNETIC_TORPEDO_ENTITY, new MagneticTorpedoEntityRender());
        this.register(EntityTypes.DEVOURER_BOSS_ENTITY, new DevourerBossRender());
        this.register(EntityTypes.TRAILBLAZER_ENTITY, new TrailblazerEntityRender());
        this.register(EntityTypes.SMOKE_BOMB, bullet);
        this.register(EntityTypes.BLAST_BULLET, fastBullet);
        this.settle();
    }

    private static register<T extends Entity>(type: EntityType<T>, renderer: EntityRenderer<T>): void {
        this.RENDERERS.set(type, renderer);
    }

    private static settle() {
        const defaultRender = new DefaultEntityRender();
        const insert = (type: EntityType<Entity>) => {
            console.warn(type.toString(), 'missing render');
            return defaultRender;
        };

        for (const type of Registries.ENTITY_TYPE) {
            this.RENDERERS.getOrInsertComputed(type, insert);
        }
    }
}
import type {Entity} from "../entity/Entity.ts";
import type {VisualEffect} from "../effect/VisualEffect.ts";
import type {Schedule} from "../type/ITimer.ts";
import type {SoundEvent} from "../sound/SoundEvent.ts";
import type {Payload} from "../network/Payload.ts";
import type {Consumer, HexColor, Predicate, Supplier} from "../type/types.ts";
import type {EntityList} from "./entity/EntityList.ts";
import type {PlayerEntity} from "../entity/player/PlayerEntity.ts";
import type {DamageSource} from "../entity/damage/DamageSource.ts";
import type {ExplosionVisual} from "./element/explosion/ExplosionVisual.ts";
import type {EntityLookUp} from "./entity/EntityLookUp.ts";
import type {NovaFlightServer} from "../server/NovaFlightServer.ts";
import type {ExplosionConfigs} from "./element/explosion/ExplosionConfigs.ts";
import type {Vec2} from "../utils/math/Vec2.ts";
import type {ParticleEffectType} from "../effect/particle/ParticleEffectType.ts";
import type {WorldMutation} from "./element/WorldMutation.ts";
import type {Seed} from "../utils/math/random/Seed.ts";
import {any} from "../utils/util.ts";
import {clamp} from "../utils/math/math.ts";
import {appEvent, type EventBus} from "../event/EventBus.ts";
import {EntityType} from "../entity/EntityType.ts";
import {DamageSources} from "../entity/damage/DamageSources.ts";
import {RegistryManager} from "../registry/RegistryManager.ts";
import {Explosion} from "./element/explosion/Explosion.ts";
import {MobEntity} from "../entity/mob/MobEntity.ts";
import {BitBlockMap} from "./section/BitBlockMap.ts";
import {AABB} from "../utils/math/AABB.ts";
import {BlockCollision} from "./collision/BlockCollision.ts";
import {ScheduleTask} from "./ScheduleTask.ts";
import {DifficultChange} from "../event/events/stage/DifficultChange.ts";
import {GameEnd} from "../event/events/game/GameEnd.ts";
import {Log} from "../utils/Log.ts";
import {WorldRandom} from "./WorldRandom.ts";


export abstract class World {
    public static readonly MAP_WIDTH = 1760;
    public static readonly MAP_HEIGHT = 1120;
    public static readonly WORLD_WIDTH = 2640;
    public static readonly WORLD_HEIGHT = 1680;
    public static readonly MAX_X_CROSS = this.WORLD_WIDTH - this.MAP_WIDTH;
    public static readonly MAX_Y_CROSS = this.WORLD_HEIGHT - this.MAP_HEIGHT;

    protected readonly blockMap: BitBlockMap = new BitBlockMap(World.MAP_WIDTH, World.MAP_HEIGHT);
    public readonly events: EventBus = appEvent;
    public readonly seed: Seed;
    public readonly randoms: WorldRandom;
    public empBurst: number = 0

    public readonly isClient: boolean;

    private difficultyLevel = 1;
    protected over = false;

    private readonly registryManager: RegistryManager;
    private readonly damageSources: DamageSources;
    private readonly scheduleTask: ScheduleTask;

    protected constructor(registryManager: RegistryManager, isClient: boolean, seed: Seed) {
        this.isClient = isClient;
        this.registryManager = registryManager;
        this.scheduleTask = new ScheduleTask();
        this.damageSources = new DamageSources(registryManager);
        this.seed = seed;
        this.randoms = new WorldRandom(this);
    }

    public isOver(): boolean {
        return this.over;
    }

    public getServer(): NovaFlightServer | null {
        return null;
    }

    public getDifficulty(): number {
        return this.difficultyLevel;
    }

    public setDifficulty(difficulty: number) {
        this.difficultyLevel = clamp(Math.floor(difficulty), 0, 16);
        this.events.emit(new DifficultChange(this.difficultyLevel));
    }

    public getMap() {
        return this.blockMap;
    }

    public abstract playSound(entity: Entity | null, sound: SoundEvent, volume?: number, pitch?: number): void;

    public abstract playLoopSound(entity: Entity | null, sound: SoundEvent, volume?: number, pitch?: number): void;

    public abstract stopLoopSound(entity: Entity | null, sound: SoundEvent): boolean;

    /**
     * 裸参数粒子,优先使用 `addParticle`.
     * @see {addParticle}
     * */
    public abstract addRawParticle(
        posX: number, posY: number,
        velX: number, velY: number,
        life: number,
        size: number,
        colorFrom: HexColor, colorTo?: HexColor,
        shape?: number,
        drag?: number
    ): void;

    public abstract addParticleVec(
        type: ParticleEffectType,
        pos: Vec2,
        count: number,
        baseAngle?: number
    ): void;

    public abstract addParticle(
        type: ParticleEffectType,
        x: number, y: number,
        count: number,
        baseAngle?: number
    ): void;

    public abstract addEffect(source: Entity | null, effect: VisualEffect): void;

    public abstract applyElement(element: WorldMutation): void;

    public createExplosion(
        source: Entity | null,
        damageSource: DamageSource | null,
        x: number,
        y: number,
        power: number,
        config: ExplosionConfigs | null = null,
        visual: ExplosionVisual | null = null
    ) {
        const explosion = new Explosion(this, source, damageSource, x, y, power, config, visual);
        explosion.apply();
        return explosion;
    }

    public close(): void {
        this.clear();
        this.events.emit(new GameEnd());
    }

    public clear(): void {
        this.scheduleTask.clear();
    }

    public tick(dt: number): void {
        this.scheduleTask.tick(dt);
    }

    public tickEntity<T extends Entity>(tickConsumer: Consumer<T>, entity: T) {
        try {
            tickConsumer(entity);
        } catch (err) {
            const type = EntityType.getId(entity.getType())?.toString() ?? 'UnknownType';
            Log.error(`Tick Entity with id: "${entity.getUUID()}", type "${type}" at\n  ${err}`);
            throw err;
        }
    }

    public abstract getEntities(): EntityList;

    public abstract getPlayers(): IteratorObject<PlayerEntity>;

    public abstract getMobs(): ReadonlySet<MobEntity>;

    public abstract addEntity(entity: Entity): void;

    public abstract removeEntity(entityId: number): void;

    public abstract getEntityById(id: number): Entity | null;

    public abstract getEntityLookup(): EntityLookUp<Entity>;

    public* searchOtherEntities(except: Entity | null, box: AABB, predicate?: Predicate<Entity>) {
        if (!predicate) predicate = any;
        const search = this.getEntityLookup().search(box);

        for (const entity of search) {
            if (entity !== except && predicate(entity)) {
                yield entity;
            }
        }
    }

    public getFirstOtherEntity(except: Entity | null, box: AABB, predicate?: Predicate<Entity>): Entity | null {
        if (!predicate) predicate = any;

        let target: Entity | null = null;
        this.getEntityLookup().findFirst(box, entity => {
            if (entity !== except && predicate(entity)) {
                target = entity;
                return true;
            }
            return false;
        });
        return target;
    }

    public* getEntityCollisions(entity: Entity | null, box: AABB) {
        if (box.getAverageSideLength() < 1E-7) return;
        yield* this.searchOtherEntities(
            entity,
            box.expandAll(1E-7),
            entity => !entity.noClip
        );
    }

    public noCollision(entity: Entity | null, box: AABB): boolean {
        return !this.getMap().intersectsBox(box) && this.getEntityCollisions(entity, box).next().value === undefined;
    }

    public raycast(start: Vec2, end: Vec2) {
        return BlockCollision.raycastBlock({
            start: start.toImmut(),
            end: end.toImmut(),
            map: this.blockMap
        });
    }

    public abstract gameOver(player: PlayerEntity): void;

    public getDamageSources(): DamageSources {
        return this.damageSources;
    }

    public getRegistryManager(): RegistryManager {
        return this.registryManager;
    }

    public abstract sendPacket(payload: Payload): void;

    public schedule(delaySec: number, fn: Supplier<void>): Schedule {
        return this.scheduleTask.schedule(delaySec, fn);
    }

    public scheduleInterval(intervalSec: number, fn: Supplier<void>): Schedule {
        return this.scheduleTask.scheduleInterval(intervalSec, fn);
    }

    public isPeaceMode(): boolean {
        return this.difficultyLevel === 0;
    }

    public getTime(): number {
        return this.scheduleTask.getTime();
    }
}
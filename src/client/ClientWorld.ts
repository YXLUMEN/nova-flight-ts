import type {Entity} from "../entity/Entity.ts";
import type {EntityHandler} from "../world/entity/EntityHandler.ts";
import type {VisualEffect} from "../effect/VisualEffect.ts";
import type {SoundEvent} from "../sound/SoundEvent.ts";
import type {DamageSource} from "../entity/damage/DamageSource.ts";
import type {ExplosionVisual} from "../world/element/explosion/ExplosionVisual.ts";
import type {ExplosionConfigs} from "../world/element/explosion/ExplosionConfigs.ts";
import type {WorldRenderer} from "./render/WorldRenderer.ts";
import type {ParticleEffectType} from "../effect/particle/ParticleEffectType.ts";
import type {Vec2} from "../utils/math/Vec2.ts";
import type {Payload} from "../network/Payload.ts";
import type {HexColor} from "../type/types.ts";
import type {Explosion} from "../world/element/explosion/Explosion.ts";
import type {WorldMutation} from "../world/element/WorldMutation.ts";
import type {Seed} from "../utils/math/random/Seed.ts";
import type {Random} from "../utils/math/random/Random.ts";
import {DEFAULT_CONFIG} from "../configs/RuntimeConfig.ts";
import {World} from "../world/World.ts";
import {ClientEntityManager} from "../world/entity/ClientEntityManager.ts";
import {EntityList} from "../world/entity/EntityList.ts";
import {RegistryManager} from "../registry/RegistryManager.ts";
import {SoundSystem} from "../sound/SoundSystem.ts";
import {NovaFlightClient} from "./NovaFlightClient.ts";
import {MobEntity} from "../entity/mob/MobEntity.ts";
import {HistoricalScore} from "../statistics/HistoricalScore.ts";
import {GameOver} from "../event/events/game/GameOver.ts";
import {PlayerEntity} from "../entity/player/PlayerEntity.ts";
import {RandomXor32} from "../utils/math/random/RandomXor32.ts";
import {SeedScope} from "../world/SeedScope.ts";
import {Log} from "../utils/Log.ts";

export class ClientWorld extends World {
    public readonly worldName: string;
    public readonly worldSound = new SoundSystem();
    public readonly visualRandom: Random;

    private readonly client: NovaFlightClient = NovaFlightClient.instance();
    private readonly worldRender: WorldRenderer;

    private readonly players = new Set<PlayerEntity>();
    private readonly entities: EntityList = new EntityList();
    private readonly entityManager: ClientEntityManager<Entity>;

    private phaseScore = 0;

    public constructor(registryManager: RegistryManager, worldRender: WorldRenderer, worldName: string, seed: Seed) {
        super(registryManager, true, seed);

        this.worldRender = worldRender;
        this.worldName = worldName;
        this.entityManager = new ClientEntityManager(this.ClientEntityHandler);
        this.visualRandom = new RandomXor32(seed, SeedScope.VISUAL);
    }

    public getClient() {
        return this.client;
    }

    public override tick(dt: number) {
        super.tick(dt);
        this.tickEntities();
    }

    public tickEntities() {
        this.players.forEach(player => {
            if (player.isRemoved()) return;
            this.tickEntity(this.clientTickEntity, player);
        })
        this.entities.forEach(entity => {
            if (entity.isRemoved()) return;
            this.tickEntity(this.clientTickEntity, entity);
        });
        this.entities.processRemovals();
    }

    public override getEntities() {
        return this.entities;
    }

    public override getPlayers() {
        return this.players.values();
    }

    public override getMobs(): ReadonlySet<MobEntity> {
        return this.entities.getMobs();
    }

    public clientTickEntity(entity: Entity) {
        entity.resetPrevious();
        entity.age++;
        entity.tick();
    }

    public override gameOver() {
        this.over = true;
        this.client.setPause(true);

        const total = this.getTotalScore();
        HistoricalScore.recordScore({
            score: total,
            killEffective: Number((total / this.getTime()).toFixed(2)),
            totalSurvivalTime: Number(this.getTime().toFixed(2)),
            playerName: this.client.playerName,
            worldName: this.worldName,
            version: DEFAULT_CONFIG.version,
            recordTime: Temporal.Now.instant().epochMilliseconds,
            devMode: this.client.player!.isUsedBeDev(),
        }).catch(Log.warn);

        this.events.emit(new GameOver());
        setTimeout(() => {
            this.client.onGameOver();
        }, 2500);
    }

    public sendPacket(payload: Payload): void {
        this.client.connection.send(payload);
    }

    public override getServer(): null {
        return null;
    }

    public addEntity(entity: Entity): void {
        this.entityManager.addEntity(entity);
    }

    public removeEntity(entityId: number): void {
        this.getEntityLookup().get(entityId)?.discard();
    }

    public getEntityById(id: number): Entity | null {
        return this.getEntityLookup().get(id);
    }

    public getEntityLookup() {
        return this.entityManager.getLookup();
    }

    public playSound(_: Entity | null, sounds: SoundEvent, volume: number = 1, pitch: number = 1): void {
        this.worldSound.playSound(sounds, volume, pitch);
    }

    public playLoopSound(_: Entity | null, sounds: SoundEvent, volume: number = 1, pitch: number = 1): void {
        this.worldSound.playLoopSound(sounds, volume, pitch);
    }

    public stopLoopSound(_: Entity | null, event: SoundEvent): boolean {
        return this.worldSound.stopLoopSound(event);
    }

    public addRawParticle(
        posX: number, posY: number,
        velX: number, velY: number,
        life: number,
        size: number,
        colorFrom: HexColor, colorTo?: HexColor,
        type: number = 0,
        acc?: number
    ) {
        this.worldRender.particleEngine.spawnRaw(
            posX, posY,
            velX, velY,
            life,
            size,
            type,
            colorFrom, colorTo,
            acc
        );
    }

    public addParticleVec(
        type: ParticleEffectType,
        pos: Vec2,
        count: number,
        baseAngle?: number
    ) {
        this.worldRender.particleEngine.spawn(type, pos.x, pos.y, count, baseAngle);
    }

    public addParticle(
        type: ParticleEffectType,
        x: number, y: number,
        count: number,
        baseAngle?: number
    ) {
        this.worldRender.particleEngine.spawn(type, x, y, count, baseAngle);
    }

    public override addEffect(_: Entity | null, effect: VisualEffect) {
        this.worldRender.addEffect(effect);
    }

    public override applyElement(element: WorldMutation) {
        element.applyClient(this);
    }

    public override createExplosion(
        source: Entity | null,
        damageSource: DamageSource | null,
        x: number,
        y: number,
        power: number,
        behaviour: ExplosionConfigs | null = null,
        visual: ExplosionVisual | null = null
    ): Explosion {
        if (visual && visual.shake > 0) {
            this.client.window.camera.addShake(visual.shake);
        }
        return super.createExplosion(source, damageSource, x, y, power, behaviour, visual);
    }

    public setTotalScore(score: number): void {
        this.phaseScore = Math.max(score, this.phaseScore);
    }

    public getTotalScore(): number {
        return this.phaseScore;
    }

    public isTechTreeHidden() {
        return document.getElementById('tech-shell')!.classList.contains('hidden');
    }

    public override clear() {
        super.clear();
        this.players.forEach(player => player.discard());
        this.entities.forEach(entity => entity.discard());
        this.entities.clear();
        this.entityManager.clear();
    }

    public readonly ClientEntityHandler: EntityHandler<Entity> = {
        startTicking: (entity: Entity) => {
            if (entity instanceof PlayerEntity) {
                this.players.add(entity);
                return;
            }
            this.entities.add(entity);
        },

        stopTicking: (entity: Entity) => {
            if (entity instanceof PlayerEntity) {
                this.players.delete(entity);
                return;
            }
            this.entities.remove(entity);
        },

        stopTracking: (_entity: Entity) => {
        },

        startTracking: (_entity: Entity) => {
        }
    };
}
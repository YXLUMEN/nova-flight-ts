import type {NovaFlightServer} from "./NovaFlightServer.ts";
import type {NbtSerializable} from "../nbt/NbtSerializable.ts";
import type {SoundEvent} from "../sound/SoundEvent.ts";
import type {Entity} from "../entity/Entity.ts";
import type {EntityHandler} from "../world/entity/EntityHandler.ts";
import type {HexColor, UUID} from "../type/types.ts";
import type {DamageSource} from "../entity/damage/DamageSource.ts";
import type {ExplosionVisual} from "../world/element/explosion/ExplosionVisual.ts";
import type {Explosion} from "../world/element/explosion/Explosion.ts";
import type {VisualEffect} from "../effect/VisualEffect.ts";
import type {ExplosionConfigs} from "../world/element/explosion/ExplosionConfigs.ts";
import type {ParticleEffectType} from "../effect/particle/ParticleEffectType.ts";
import type {Vec2} from "../utils/math/Vec2.ts";
import type {Payload} from "../network/Payload.ts";
import type {RegistryManager} from "../registry/RegistryManager.ts";
import type {PhaseConfig} from "../world/stage/PhaseConfig.ts";
import type {Seed} from "../utils/math/random/Seed.ts";
import {DEFAULT_PHASES} from "../configs/StageConfig.ts";
import {Log} from "../utils/Log.ts";
import {Stage} from "../world/stage/Stage.ts";
import {NbtCompound} from "../nbt/element/NbtCompound.ts";
import {World} from "../world/World.ts";
import {SoundEventS2CPacket} from "../network/packet/s2c/SoundEventS2CPacket.ts";
import {StopSoundS2CPacket} from "../network/packet/s2c/StopSoundS2CPacket.ts";
import {EntityType} from "../entity/EntityType.ts";
import {EntityList} from "../world/entity/EntityList.ts";
import {ServerEntityManager} from "../world/entity/ServerEntityManager.ts";
import {ServerPlayerEntity} from "./entity/ServerPlayerEntity.ts";
import {MobEntity} from "../entity/mob/MobEntity.ts";
import {EntityRemoveS2CPacket} from "../network/packet/s2c/EntityRemoveS2CPacket.ts";
import {EntityTrackerEntry} from "./network/EntityTrackerEntry.ts";
import {ExplosionS2CPacket} from "../network/packet/s2c/ExplosionS2CPacket.ts";
import {ParticleS2CPacket} from "../network/packet/s2c/ParticleS2CPacket.ts";
import {EntityTypes} from "../entity/EntityTypes.ts";
import {EffectCreateS2CPacket} from "../network/packet/s2c/EffectCreateS2CPacket.ts";
import {GameOverS2CPacket} from "../network/packet/s2c/GameOverS2CPacket.ts";
import {DifficultChangeS2CPacket} from "../network/packet/s2c/DifficultChangeS2CPacket.ts";
import {EntityHitResult} from "../world/collision/EntityHitResult.ts";
import {MobBulletEntity} from "../entity/projectile/MobBulletEntity.ts";
import {MobMissileEntity} from "../entity/projectile/MobMissileEntity.ts";
import {PreparedParticleS2CPacket} from "../network/packet/s2c/PreparedParticleS2CPacket.ts";
import {EntityPredicates} from "../world/predicate/EntityPredicates.ts";
import {ExplosionEvent} from "../event/events/ExplosionEvent.ts";
import {GameOver} from "../event/events/game/GameOver.ts";
import {RandomXor} from "../utils/math/random/RandomXor.ts";
import type {WorldMutation} from "../world/element/WorldMutation.ts";
import {WorldMutationS2CPacket} from "../network/packet/s2c/WorldMutationS2CPacket.ts";
import {SeedScope} from "../world/SeedScope.ts";

export class ServerWorld extends World implements NbtSerializable {
    private readonly server: NovaFlightServer;

    public stage: Stage;
    private phase: number = 0;

    private readonly entities: EntityList = new EntityList();
    private readonly entityManager: ServerEntityManager<Entity>;
    private readonly trackedEntities: Map<number, EntityTrackerEntry> = new Map();

    public constructor(registryManager: RegistryManager, server: NovaFlightServer, seed: Seed) {
        super(registryManager, false, seed);

        this.server = server;
        this.entityManager = new ServerEntityManager(this.ServerEntityHandler);
        this.stage = new Stage(DEFAULT_PHASES, new RandomXor(seed, SeedScope.STAGE_SPAWN));
        this.serverTickEntity = this.serverTickEntity.bind(this);
    }

    public override tick(dt: number) {
        super.tick(dt);

        this.stage.tick(this);

        for (const entity of this.entities.iter()) {
            if (entity.isRemoved()) continue;
            this.tickEntity(this.serverTickEntity, entity);
            if (this.over) break;
        }

        this.entities.processRemovals();
        for (const entry of this.trackedEntities.values()) {
            entry.tick();
        }

        if (this.empBurst > 0) this.empBurst--;
    }

    private serverTickEntity(entity: Entity): void {
        entity.resetPrevious();
        entity.age++;
        entity.tick();

        if (entity.isPlayer()) {
            this.tickPlayer(entity as ServerPlayerEntity);
        }
    }

    private tickPlayer(player: ServerPlayerEntity) {
        if (player.invulnerable) return;

        const box = player.getBoundingBox();
        const search = this.searchOtherEntities(player, box, EntityPredicates.ALIVE_NOT_PLAYER);

        for (const entity of search) {
            if (entity instanceof MobEntity) {
                entity.attack(player);
                // 约等于无敌时间. 后续版本可能考虑移除
                return;
            }

            // 下面优化基于两个假设:
            // 敌方子弹慢速假设, 少量玩家假设
            if (entity instanceof MobBulletEntity || entity instanceof MobMissileEntity) {
                entity.onCollision(new EntityHitResult(player.positionRef, player));
            }
        }
    }

    public override gameOver(player: ServerPlayerEntity): void {
        if (!this.server.isHost(player.profile())) {
            player.networkHandler!.send(GameOverS2CPacket.INSTANCE);
            return;
        }

        this.over = true;
        this.server.setPause(true);
        this.sendPacket(GameOverS2CPacket.INSTANCE);
        this.events.emit(new GameOver());
    }

    public sendPacket(payload: Payload): void {
        this.server.networkBus.enqueue(payload);
    }

    /**
     * 将传入实体直接加入世界,忽视世界状态
     * */
    public override addEntity(entity: Entity): void {
        this.entityManager.addEntity(entity);
    }

    /**
     * 在世界中生成实体的标准方式
     * 区别于
     * @see {addEntity}
     * */
    public spawnEntity(entity: Entity): boolean {
        if (this.isPeaceMode() && entity instanceof MobEntity) {
            return false;
        }
        if (entity.isRemoved()) {
            Log.warn(`Tried to add entity ${EntityType.getId(entity.getType())} but it was marked as removed already`);
            return false;
        }

        return this.entityManager.addEntity(entity);
    }

    public addPlayer(player: ServerPlayerEntity): void {
        const entity = this.getEntity(player.getUUID());
        if (entity) {
            Log.warn(`Force-added player with duplicate UUID ${player.getUUID()}`);
            entity.discard();
            this.removePlayer(entity as ServerPlayerEntity);
        }

        this.entityManager.addEntity(player);
    }

    public override removeEntity(entityId: number): void {
        this.getEntityLookup().get(entityId)?.discard();
    }

    public removePlayer(player: ServerPlayerEntity): void {
        player.discard();
    }

    public override getEntityById(id: number): Entity | null {
        return this.getEntityLookup().get(id);
    }

    public getEntity(uuid: UUID): Entity | null {
        return this.getEntityLookup().getByUUID(uuid);
    }

    public override getEntityLookup() {
        return this.entityManager.getLookup();
    }

    public override getEntities(): EntityList {
        return this.entities;
    }

    public override getPlayers() {
        return this.server.playerManager.iterPlayers();
    }

    public override getMobs(): ReadonlySet<MobEntity> {
        return this.entities.getMobs();
    }

    public override setDifficulty(difficulty: number) {
        if (difficulty === this.getDifficulty()) return;
        super.setDifficulty(difficulty);
        this.sendPacket(new DifficultChangeS2CPacket(difficulty));
    }

    public setStage(phases: PhaseConfig[]) {
        this.stage.detach();
        this.stage = new Stage(phases, new RandomXor(this.seed, SeedScope.STAGE_SPAWN));
    }

    public getPhase(): number {
        return this.phase;
    }

    public setPhase(phase: number): void {
        this.phase = Math.max(0, phase);
    }

    public addPhase(phase: number): void {
        this.setPhase(this.phase + phase);
    }

    public override getServer(): NovaFlightServer {
        return this.server;
    }

    public override playSound(entity: Entity | null, sound: SoundEvent, volume: number = 1, pitch: number = 1): void {
        if (entity instanceof ServerPlayerEntity) {
            this.server.networkBus
                .exclude(new SoundEventS2CPacket(sound, volume, pitch, false), entity.profile());
            return;
        }
        this.sendPacket(new SoundEventS2CPacket(sound, volume, pitch, false));
    }

    public override playLoopSound(entity: Entity | null, sound: SoundEvent, volume: number = 1, pitch: number = 1): void {
        if (entity instanceof ServerPlayerEntity) {
            this.server.networkBus
                .exclude(new SoundEventS2CPacket(sound, volume, pitch, true), entity.profile());
            return;
        }
        this.sendPacket(new SoundEventS2CPacket(sound, volume, pitch, true));
    }

    public override stopLoopSound(_: Entity | null, sounds: SoundEvent): boolean {
        this.sendPacket(new StopSoundS2CPacket(sounds));
        return true;
    }

    public override addEffect(): void {
    }

    public override applyElement(element: WorldMutation) {
        element.apply(this);
        this.sendPacket(new WorldMutationS2CPacket(element));
    }

    public spawnVisual(source: Entity | null, effect: VisualEffect): void {
        if (source instanceof ServerPlayerEntity) {
            this.server.networkBus.exclude(new EffectCreateS2CPacket(effect), source.profile());
            return;
        }
        this.sendPacket(new EffectCreateS2CPacket(effect));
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
        const explosion = super.createExplosion(source, damageSource, x, y, power, behaviour, visual);
        const packet = new ExplosionS2CPacket(x, y, power, behaviour, visual);
        this.sendPacket(packet);

        this.events.emit(new ExplosionEvent(this, explosion));
        return explosion;
    }

    public override addRawParticle(): void {
    }

    public spawnRawParticle(
        posX: number, posY: number,
        offsetX: number, offsetY: number,
        count: number,
        speed: number,
        life: number,
        size: number,
        colorFrom: HexColor, colorTo?: HexColor,
    ): void {
        this.sendPacket(ParticleS2CPacket.create(
            posX, posY, offsetX, offsetY, count, speed, life, size, colorFrom, colorTo ?? colorFrom
        ));
    }

    public override addParticleVec() {
    }

    public override addParticle() {
    }

    public spawnParticle(type: ParticleEffectType, pos: Vec2, count: number, baseAngle: number = 0) {
        this.sendPacket(new PreparedParticleS2CPacket(type, pos, count, baseAngle));
    }

    public writeNBT(root: NbtCompound): NbtCompound {
        root.setUint32Array('seed', this.seed.toWords());

        const entityList: NbtCompound[] = [];
        for (const entity of this.entities.iter()) {
            if (!entity.shouldSave()) continue;

            const type = entity.getType();
            if (type === EntityTypes.PLAYER) continue;

            const typeId = EntityType.getId(type);
            if (!typeId) {
                Log.warn(`EntityType ${type.toString()} maybe unregistered.`);
                continue;
            }

            try {
                const nbt = new NbtCompound();
                nbt.setString('type', typeId.toString());
                entity.writeNBT(nbt);
                entityList.push(nbt);
            } catch (err) {
                Log.error(`Error when write Entity NBT:\n  ${err}`);
            }
        }
        root.setCompoundArray('entities', entityList);

        this.stage.writeNBT(root);
        root.setUint32('phase_score', this.phase);
        root.setInt8('difficulty', this.getDifficulty());

        this.blockMap.writeNBT(root);
        return root;
    }

    public readNBT(nbt: NbtCompound) {
        const entityNbt = nbt.getCompoundArray('entities');
        if (entityNbt) this.loadEntity(entityNbt);

        this.stage.readNBT(nbt);
        this.phase = nbt.getUint32('phase_score');
        super.setDifficulty(nbt.getInt8('difficulty', 1)); // skip net sync
        this.blockMap.readNBT(nbt);
    }

    private loadEntity(nbtList: NbtCompound[]) {
        for (const nbt of nbtList) {
            const typeName = nbt.getString('type');
            const entityType = EntityType.get(typeName);

            if (!entityType) continue;
            const entity = entityType.create(this);
            try {
                entity.readNBT(nbt);
            } catch (err) {
                Log.error(err);
                continue;
            }
            this.spawnEntity(entity);
        }
    }

    public override clear(): void {
        super.clear();

        this.getPlayers().forEach(player => player.discard());
        this.entities.forEach(entity => entity.discard());
        this.entities.clear();
        this.trackedEntities.clear();
        this.entityManager.clear();
    }

    public saveAll(): NbtCompound {
        return this.writeNBT(new NbtCompound());
    }

    public readonly ServerEntityHandler: EntityHandler<Entity> = {
        startTicking: (entity: Entity) => {
            this.entities.add(entity);
        },
        stopTicking: (entity: Entity) => {
            this.entities.remove(entity);
        },
        startTracking: (entity: Entity) => {
            const interval = entity.getType().getTrackingTickInterval();
            if (interval < 0) return;

            const tracker = new EntityTrackerEntry(this, entity, interval, false);
            this.trackedEntities.set(entity.getId(), tracker);
            this.sendPacket(entity.createSpawnPacket());
        },
        stopTracking: (entity: Entity) => {
            this.trackedEntities.delete(entity.getId());
            this.sendPacket(new EntityRemoveS2CPacket(entity.getId()));
        }
    };
}
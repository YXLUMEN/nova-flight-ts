import type {Entity} from "../../../entity/Entity.ts";
import type {NovaFlightClient} from "../../NovaFlightClient.ts";
import type {UUID} from "../../../type/types.ts";
import type {ClientConnection} from "../ClientConnection.ts";
import type {NotGiveUpS2CPacket} from "../../../network/packet/s2c/NotGiveUpS2CPacket.ts";
import type {TickChangeS2CPacket} from "../../../network/packet/s2c/TickChangeS2CPacket.ts";
import type {PlayerProfilesS2CPacket} from "../../../network/packet/s2c/PlayerProfilesS2CPacket.ts";
import type {EntitiesRemoveS2CPacket} from "../../../network/packet/s2c/EntitiesRemoveS2CPacket.ts";
import type {ParticleEmitterS2CPacket} from "../../../network/packet/s2c/ParticleEmitterS2CPacket.ts";
import type {LaserWeaponS2CPacket} from "../../../network/packet/s2c/LaserWeaponS2CPacket.ts";
import type {GameOverS2CPacket} from "../../../network/packet/s2c/GameOverS2CPacket.ts";
import type {StopSoundS2CPacket} from "../../../network/packet/s2c/StopSoundS2CPacket.ts";
import type {EntitySpawnS2CPacket} from "../../../network/packet/s2c/EntitySpawnS2CPacket.ts";
import type {JoinGameS2CPacket} from "../../../network/packet/s2c/JoinGameS2CPacket.ts";
import type {EntityRemoveS2CPacket} from "../../../network/packet/s2c/EntityRemoveS2CPacket.ts";
import type {EntityPositionS2CPacket} from "../../../network/packet/s2c/EntityPositionS2CPacket.ts";
import type {ExplosionS2CPacket} from "../../../network/packet/s2c/ExplosionS2CPacket.ts";
import type {EntityVelocityUpdateS2CPacket} from "../../../network/packet/s2c/EntityVelocityUpdateS2CPacket.ts";
import type {EntityTrackerUpdateS2CPacket} from "../../../network/packet/s2c/EntityTrackerUpdateS2CPacket.ts";
import type {EntityMoveS2CPacket} from "../../../network/packet/s2c/EntityMoveS2CPacket.ts";
import type {EntityDamageS2CPacket} from "../../../network/packet/s2c/EntityDamageS2CPacket.ts";
import type {ParticleS2CPacket} from "../../../network/packet/s2c/ParticleS2CPacket.ts";
import type {EntityAttributesS2CPacket} from "../../../network/packet/s2c/EntityAttributesS2CPacket.ts";
import type {EntityBatchSpawnS2CPacket} from "../../../network/packet/s2c/EntityBatchSpawnS2CPacket.ts";
import type {EntityNbtS2CPacket} from "../../../network/packet/s2c/EntityNbtS2CPacket.ts";
import type {InventoryS2CPacket} from "../../../network/packet/s2c/InventoryS2CPacket.ts";
import type {EffectCreateS2CPacket} from "../../../network/packet/s2c/EffectCreateS2CPacket.ts";
import type {SoundEventS2CPacket} from "../../../network/packet/s2c/SoundEventS2CPacket.ts";
import type {PlayerSetScoreS2CPacket} from "../../../network/packet/s2c/PlayerSetScoreS2CPacket.ts";
import type {PlayerAddScoreS2CPacket} from "../../../network/packet/s2c/PlayerAddScoreS2CPacket.ts";
import type {ClientCommandSource} from "../../command/ClientCommandSource.ts";
import type {PlayerDisconnectS2CPacket} from "../../../network/packet/s2c/PlayerDisconnectS2CPacket.ts";
import type {PlayerJoinS2CPacket} from "../../../network/packet/s2c/PlayerJoinS2CPacket.ts";
import type {PlayerProfileSyncS2CPacket} from "../../../network/packet/s2c/PlayerProfileSyncS2CPacket.ts";
import type {EntityStatusEffectS2CPacket} from "../../../network/packet/s2c/EntityStatusEffectS2CPacket.ts";
import type {RemoveEntityStatusEffectS2CPacket} from "../../../network/packet/s2c/RemoveEntityStatusEffectS2CPacket.ts";
import type {ItemCooldownUpdateS2CPacket} from "../../../network/packet/s2c/ItemCooldownUpdateS2CPacket.ts";
import type {PlayAudioS2CPacket} from "../../../network/packet/s2c/PlayAudioS2CPacket.ts";
import {type AudioControlS2CPacket, AudioControlType} from "../../../network/packet/s2c/AudioControlS2CPacket.ts";
import type {AudioStopS2CPacket} from "../../../network/packet/s2c/AudioStopS2CPacket.ts";
import type {DifficultChangeS2CPacket} from "../../../network/packet/s2c/DifficultChangeS2CPacket.ts";
import type {GameMessageS2CPacket} from "../../../network/packet/s2c/GameMessageS2CPacket.ts";
import type {TranslatableTextS2CPacket} from "../../../network/packet/s2c/TranslatableTextS2CPacket.ts";
import type {PongS2CPacket} from "../../../network/packet/s2c/PongS2CPacket.ts";
import type {BlockChangeS2CPacket} from "../../../network/packet/s2c/BlockChangeS2CPacket.ts";
import type {BatchBlockChangesPacket} from "../../../network/packet/common/BatchBlockChangesPacket.ts";
import type {SetPlayerInventoryS2CPacket} from "../../../network/packet/s2c/SetPlayerInventoryPacket.ts";
import type {PlayerPositionS2CPacket} from "../../../network/packet/s2c/PlayerPositionS2CPacket.ts";
import type {PreparedParticleS2CPacket} from "../../../network/packet/s2c/PreparedParticleS2CPacket.ts";
import type {ScreenShakeS2CPacket} from "../../../network/packet/s2c/ScreenShakeS2CPacket.ts";
import type {EntityPositionForceS2CPacket} from "../../../network/packet/s2c/EntityPositionForceS2CPacket.ts";
import type {StageChangeS2CPacket} from "../../../network/packet/s2c/StageChangeS2CPacket.ts";
import {randInt, squareDist} from "../../../utils/math/math.ts";
import {Vec2} from "../../../utils/math/Vec2.ts";
import {GameProfile} from "../../../server/entity/GameProfile.ts";
import {TranslatableText} from "../../../i18n/TranslatableText.ts";
import {ClientWorld} from "../../ClientWorld.ts";
import {ConnectionState} from "../../../network/ConnectionState.ts";
import {ClientCommonHandler} from "./ClientCommonHandler.ts";
import {CommandDispatcher} from "../../../brigadier/CommandDispatcher.ts";
import {EntityTypes} from "../../../entity/EntityTypes.ts";
import {LivingEntity} from "../../../entity/LivingEntity.ts";
import {LocalPlayerEntity} from "../../entity/LocalPlayerEntity.ts";
import {RemotePlayerEntity} from "../../entity/RemotePlayerEntity.ts";
import {StatusEffectInstance} from "../../../entity/effect/StatusEffectInstance.ts";
import {PhaseLasers} from "../../../item/weapon/PhaseLasers.ts";
import {LaserBeamEffect} from "../../../effect/LaserBeamEffect.ts";
import {TargetDrone} from "../../../entity/mob/TargetDrone.ts";
import {MobEntity} from "../../../entity/mob/MobEntity.ts";
import {ParticleEffects} from "../../../effect/particle/ParticleEffects.ts";
import {Settings} from "../../settings/Settings.ts";
import {BGMManager} from "../../../sound/BGMManager.ts";
import {AudioManager} from "../../../sound/AudioManager.ts";
import {LatencyCalculator} from "../../../network/LatencyCalculator.ts";
import {PingC2SPacket} from "../../../network/packet/c2s/PingC2SPacket.ts";
import {CommandExecutionC2SPacket} from "../../../network/packet/c2s/CommandExecutionC2SPacket.ts";
import {PlayerFinishLoginC2SPacket} from "../../../network/packet/c2s/PlayerFinishLoginC2SPacket.ts";
import {AcceptTeleportC2SPacket} from "../../../network/packet/c2s/AcceptTeleportC2SPacket.ts";
import {StageEnter} from "../../../event/events/stage/StageEnter.ts";
import type {WorldMutationS2CPacket} from "../../../network/packet/s2c/WorldMutationS2CPacket.ts";
import {Seed} from "../../../utils/math/random/Seed.ts";

export class ClientPlayHandler extends ClientCommonHandler {
    private readonly commandDispatcher: CommandDispatcher<ClientCommandSource>;
    private readonly playerProfiles: Map<UUID, GameProfile>;

    private world: ClientWorld | null = null;

    private readonly latency: LatencyCalculator;
    private pingInterval: number | undefined = undefined;

    public constructor(client: NovaFlightClient, connection: ClientConnection) {
        super(client, connection, ConnectionState.PLAY);
        this.commandDispatcher = new CommandDispatcher();
        this.playerProfiles = new Map();
        this.latency = new LatencyCalculator();
    }

    public onPong(_: PongS2CPacket): void {
        this.latency.onPong();
    }

    public async onGameJoin(packet: JoinGameS2CPacket) {
        const seed = Seed.fromString(packet.worldName);
        this.world = new ClientWorld(
            this.client.registryManager,
            this.client.worldRender,
            packet.worldName,
            seed
        );
        await this.client.joinGame(this.world);
        if (this.client.player === null) {
            const profile = new GameProfile(
                this.client.connection.getSessionId(),
                this.client.clientId,
                this.client.playerName
            );
            this.client.player = new LocalPlayerEntity(EntityTypes.PLAYER, this.world, this.client.input, profile);
            this.client.player.setYaw(-1.57079);
        }

        this.client.player.setUuid(this.client.clientId);
        this.client.player.setId(packet.playerEntityId);
        this.world.addEntity(this.client.player);
        this.client.setPause(false);
        this.client.window.hud.setPlayer(this.client.player);
        this.send(PlayerFinishLoginC2SPacket.INSTANCE);

        clearInterval(this.pingInterval);
        this.pingInterval = setInterval(() => this.ping(), 2000);
    }

    public onPlayerJoin(packet: PlayerJoinS2CPacket): void {
        if (this.playerProfiles.has(packet.uuid)) return;
        this.playerProfiles.set(packet.uuid, new GameProfile(0, packet.uuid, packet.playerName));
        this.client.clientCommandManager.addPlainMessage(`\x1b[32m${packet.playerName}\x1b[0m join the game`);
        this.client.isMultiplayer = this.playerProfiles.size > 1;
    }

    public onPlayerProfiles(packet: PlayerProfilesS2CPacket) {
        for (let i = 0; i < packet.uuids.length; i++) {
            const uuid = packet.uuids[i];
            if (this.playerProfiles.has(uuid)) continue;
            this.playerProfiles.set(uuid, new GameProfile(0, uuid, packet.playerNames[i]));
        }
    }

    public override onPlayerDisconnect(packet: PlayerDisconnectS2CPacket) {
        const world = this.world;
        if (world) {
            const player = world.getEntityLookup().getByUUID(packet.uuid);
            if (player) world.removeEntity(player.getId());
        }

        this.playerProfiles.delete(packet.uuid);
        this.client.isMultiplayer = this.playerProfiles.size > 1;
        super.onPlayerDisconnect(packet);
    }

    public onPlayerTeleport(packet: PlayerPositionS2CPacket): void {
        const player = this.client.player;
        if (!player) return;

        const change = packet.change;
        player.snapTo(change.position.x, change.position.y, change.yaw);
        player.setVelocityByVec(change.velocity);

        this.send(new AcceptTeleportC2SPacket(packet.id));
    }

    public onEntityMove(packet: EntityMoveS2CPacket) {
        const entity = this.world?.getEntityById(packet.entityId);
        if (!entity) return;
        if (entity.isLogicalSide()) return;

        if (packet.positionChanged) {
            const trackedPos = entity.getPositionDelta();
            const deltaPos = trackedPos.withDelta(packet.deltaX, packet.deltaY);
            trackedPos.setBase(deltaPos.x, deltaPos.y);

            const yaw = packet.rotate ? packet.yaw : undefined;
            entity.moveOrInterpolateTo(deltaPos, yaw);
        } else if (packet.rotate) {
            entity.moveOrInterpolateTo(undefined, packet.yaw);
        }
    }

    public onEntityPosition(packet: EntityPositionS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (!entity) return;

        entity.setDeltaMovement(packet.x, packet.y);
        if (entity === this.client.player) {
            this.handleLocalPlayer(this.client.player, packet);
            return;
        }

        if (entity.isLogicalSide()) return;

        const dist = squareDist(entity.getX(), entity.getY(), packet.x, packet.y);
        if (dist > 4096) {
            entity.snapTo(packet.x, packet.y, packet.yaw);
        } else {
            entity.moveOrInterpolateTo(new Vec2(packet.x, packet.y), packet.yaw);
        }
    }

    private handleLocalPlayer(player: LocalPlayerEntity, packet: EntityPositionS2CPacket): void {
        const dx = packet.x - player.getX();
        const dy = packet.y - player.getY();
        const dist = dx * dx + dy * dy;
        if (dist < 1) return;

        if (dist > 1024) {
            player.snapTo(packet.x, packet.y, packet.yaw);
            return;
        }

        player.moveOrInterpolateTo(new Vec2(packet.x, packet.y));
    }

    public onForceEntityPosition(packet: EntityPositionForceS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (!entity) return;

        entity.setDeltaMovement(0, 0);
        entity.snapTo(packet.x, packet.y, packet.yaw);
    }

    public onEntitySpawn(packet: EntitySpawnS2CPacket): void {
        if (!this.world) return;
        const entity = this.createEntity(packet);
        if (!entity) return;

        entity.onSpawnPacket(packet);
        this.world.addEntity(entity);
    }

    private createEntity(packet: EntitySpawnS2CPacket): Entity | null {
        const entityType = packet.entityType;
        if (entityType === EntityTypes.PLAYER) {
            if (packet.uuid === this.client.clientId) {
                console.warn(`Conflict uuid with client ${packet.uuid}`);
                return null;
            }
            if (!this.playerProfiles.has(packet.uuid)) {
                console.warn(`Server attempted to add player prior to sending player info (Player id ${packet.uuid})`);
                return null;
            }
            return new RemotePlayerEntity(EntityTypes.PLAYER, this.world!);
        }

        return entityType.create(this.world!);
    }

    public onEntityBatchSpawn(packet: EntityBatchSpawnS2CPacket): void {
        for (const entry of packet.entities) {
            this.onEntitySpawn(entry);
        }
    }

    public onEntityDamage(packet: EntityDamageS2CPacket): void {
        const world = this.world;
        if (!world) return;

        const entity = world.getEntityById(packet.entityId);
        const enable = Settings.DAMAGE_POPUP.get();
        if (entity === null) {
            if (!enable) return;
            this.client.worldRender.addDamagePopup(
                packet.pos.x,
                packet.pos.y - 10,
                packet.damage,
                packet.color,
                20,
            );
            return;
        }

        if (entity === this.client.player) {
            this.client.window.hud.onPlayerDamage(packet.damage);
        } else if (entity instanceof MobEntity) {
            world.addParticleVec(ParticleEffects.HIT, entity.positionRef, 1);
            if (entity instanceof TargetDrone) {
                entity.push(packet.damage);
            }
        }

        if (!enable) return;
        const pos = entity.positionRef;
        this.client.worldRender.addDamagePopup(
            pos.x,
            pos.y - entity.getHeight(),
            packet.damage,
            packet.color,
            20,
            packet.entityId
        );
    }

    public onGameOver(_: GameOverS2CPacket): void {
        if (this.world && this.client.player) {
            this.world.gameOver();
        }
    }

    public onEntityRemove(packet: EntityRemoveS2CPacket): void {
        this.world?.removeEntity(packet.entityId);
    }

    public onEntitiesRemove(packet: EntitiesRemoveS2CPacket): void {
        if (!this.world) return;
        for (const id of packet.entityIds) {
            this.world.removeEntity(id);
        }
    }

    public onEntityVelocityUpdate(packet: EntityVelocityUpdateS2CPacket) {
        const entity = this.world?.getEntityById(packet.entityId);
        if (entity) {
            entity.setVelocityClient(packet.velocityX, packet.velocityY);
        }
    }

    public onEntityTrackerUpdate(packet: EntityTrackerUpdateS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (entity) {
            entity.getDataTracker().assignValues(packet.trackedValues);
        }
    }

    public onExplosion(packet: ExplosionS2CPacket) {
        this.world?.createExplosion(null, null,
            packet.x, packet.y, packet.power,
            packet.configs,
            packet.visual
        );
    }

    public onParticle(packet: ParticleS2CPacket): void {
        const world = this.world;
        if (!world) return;

        if (packet.count === 0) {
            const vx = packet.speed * packet.offsetX;
            const vy = packet.speed * packet.offsetY;
            world.addRawParticle(
                packet.posX, packet.posY,
                vx, vy,
                packet.life,
                packet.size,
                packet.colorFrom,
                packet.colorTo
            );
            return;
        }

        for (let i = packet.count; i--;) {
            const ox = this.gaussian.nextGaussian() * packet.offsetX;
            const oy = this.gaussian.nextGaussian() * packet.offsetY;
            const vx = this.gaussian.nextGaussian() * packet.speed;
            const vy = this.gaussian.nextGaussian() * packet.speed;
            world.addRawParticle(
                packet.posX + ox, packet.posY + oy,
                vx, vy,
                packet.life,
                packet.size,
                packet.colorFrom, packet.colorTo
            );
        }
    }

    public onPreparedParticle(packet: PreparedParticleS2CPacket): void {
        if (!this.world) return;
        this.world.addParticleVec(packet.particle, packet.pos, packet.count, packet.baseAngle);
    }

    public onParticleEmitter(packet: ParticleEmitterS2CPacket): void {
        if (!this.world) return;

        if (!packet.forEntity) {
            this.client.worldRender.particleEngine.createEmitter(packet.x, packet.y, packet.particle, packet.lifeTick);
            return;
        }

        const entity = this.world.getEntityById(packet.entityId);
        if (!entity) {
            console.warn(`Entity with id "${packet.entityId}" not found`);
            return;
        }
        this.client.worldRender.particleEngine.createEmitterAtEntity(entity, packet.particle, packet.lifeTick);
    }

    public onEntityAttributes(packet: EntityAttributesS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (!entity) return;
        if (!(entity instanceof LivingEntity)) {
            throw new Error(`Server tried to update attributes of a non-living entity: ${entity}`);
        }

        const container = entity.getAttributes();
        for (const entry of packet.entries) {
            const instance = container.getInstance(entry.attribute);
            if (!instance) {
                console.warn(`Entity ${entity} does not have attribute ${entry.attribute.getRegistryKey().getValue()}`);
                continue;
            }
            instance.setBaseValue(entry.base);
            instance.clearModifiers();

            for (const modifier of entry.modifiers) {
                instance.addModifier(modifier);
            }
        }
    }

    public onEntityNbt(packet: EntityNbtS2CPacket) {
        const entity = this.world?.getEntityLookup().get(packet.entityId);
        if (!entity) return;
        entity.readNBT(packet.nbt);
    }

    public onInventory(packet: InventoryS2CPacket): void {
        if (!this.client.player) return;

        if (packet.revision === 0 || packet.revision > this.client.player.getRevision()) {
            this.client.player.updateSlotStacks(packet.revision, packet.contents);
        }
    }

    public onSetInventory(packet: SetPlayerInventoryS2CPacket): void {
        if (!this.client.player) return;
        packet.contents.setHolder(this.client.player);
        this.client.player.getInventory().setItem(packet.slot, packet.contents);
        this.client.player.reloadActiveSpecials();
    }

    public onEffectCreate(packet: EffectCreateS2CPacket) {
        this.world?.addEffect(null, packet.effect);
    }

    public onPlaySound(packet: SoundEventS2CPacket): void {
        const world = this.world;
        if (!world) return;

        if (packet.loop) {
            world.playLoopSound(null, packet.soundEvent, packet.volume, packet.pitch);
        } else {
            world.playSound(null, packet.soundEvent, packet.volume, packet.pitch);
        }
    }

    public onStopSound(packet: StopSoundS2CPacket): void {
        const world = this.world;
        if (!world) return;
        world.stopLoopSound(null, packet.soundEvent);
    }

    public onPlayAudio(packet: PlayAudioS2CPacket): void {
        void AudioManager.play(packet.audio, packet.loop);
    }

    public onAudioControl(packet: AudioControlS2CPacket): void {
        switch (packet.action) {
            case AudioControlType.PAUSE:
                AudioManager.pause();
                break;
            case AudioControlType.RESUME:
                AudioManager.resume();
                break;
            case AudioControlType.RESET:
                AudioManager.reset()
                break;
            case AudioControlType.NEXT:
                void BGMManager.next();
                break;
            case AudioControlType.LEAP:
                AudioManager.leap(packet.leap);
                break;
        }
    }

    public onAudioStop(packet: AudioStopS2CPacket): void {
        if (packet.audio !== AudioManager.getCurrentPlaying()) return;
        AudioManager.stop();
    }

    public onPlayerScore(packet: PlayerSetScoreS2CPacket): void {
        this.client.player?.setScore(packet.score);
    }

    public onPlayerAddScore(packet: PlayerAddScoreS2CPacket): void {
        const score = packet.decrease ? -packet.score : packet.score;
        const current = this.client.player?.getScore();
        if (!current) return;

        this.client.player?.setScore(current + score);
    }

    public onGameMessage(packet: GameMessageS2CPacket): void {
        const msg = packet.value;
        this.client.clientCommandManager.addPlainMessage(msg);
    }

    public onTranslateText(packet: TranslatableTextS2CPacket): void {
        const text = new TranslatableText(packet.key, packet.args);
        this.client.clientCommandManager.addPlainMessage(text.toString());
    }

    public onSyncProfile(packet: PlayerProfileSyncS2CPacket): void {
        const player = this.client.player;
        if (!player) return;

        player.setDevMode(packet.devMode);
    }

    public onEntityEffect(packet: EntityStatusEffectS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (entity instanceof LivingEntity) {
            const registryEntry = packet.effectId;
            const instance = new StatusEffectInstance(registryEntry, packet.duration, packet.amplifier);
            entity.setStatusEffect(instance, null);
        }
    }

    public onRemoveEntityEffect(packet: RemoveEntityStatusEffectS2CPacket): void {
        const entity = this.world?.getEntityById(packet.entityId);
        if (entity instanceof LivingEntity) {
            entity.forceRemoveEffect(packet.effectId);
        }
    }

    public onItemCooldown(packet: ItemCooldownUpdateS2CPacket): void {
        const player = this.client.player;
        if (!player) return;
        player.cooldownManager.set(packet.item, packet.duration);
    }

    public onLaserWeapon(packet: LaserWeaponS2CPacket): void {
        const manager = PhaseLasers.MANAGER;

        if (packet.activate) {
            const beamFx = manager.get(packet.laserId);
            if (beamFx && beamFx.isAlive()) {
                beamFx.kill();
            }

            const newBeamFx = new LaserBeamEffect(packet.color, packet.width, 10);
            newBeamFx.reset(packet.start, packet.end);
            manager.set(packet.laserId, newBeamFx);
            this.world!.addEffect(null, newBeamFx);
        } else if (packet.change) {
            const beamFx = manager.get(packet.laserId);
            if (beamFx && beamFx.isAlive()) {
                beamFx?.setByVec(packet.start, packet.end);
            }
        } else {
            manager.release(packet.laserId);
        }
    }

    public onDifficultChange(packet: DifficultChangeS2CPacket): void {
        this.world?.setDifficulty(packet.difficult);
    }

    public onBlockChange(packet: BlockChangeS2CPacket): void {
        this.world?.getMap().set(packet.x, packet.y, packet.block);
        this.client.worldRender.onBlockChange();
    }

    public onBatchChanges(packet: BatchBlockChangesPacket): void {
        if (!this.world) return;
        const map = this.world.getMap();
        packet.foreach((type, x, y) => map.set(x, y, type));
        this.client.worldRender.onBlockChange();
    }

    public onScreenShake(packet: ScreenShakeS2CPacket): void {
        this.client.window.camera.addShake(packet.amount, packet.limit);
    }

    public onTickChange(packet: TickChangeS2CPacket): void {
        this.client.getTickManager().setRate(packet.rate);
    }

    public onNGU(_: NotGiveUpS2CPacket): void {
        if (!this.world) return;
        const notice = this.client.layer.showNotice('');

        this.world.schedule(2, () => {
            const text = TranslatableText.of(`entity.player.respawn_${randInt(0, 6)}`);
            notice.setMessage(text, 'Minecraft', '48px');
        });
        this.world.schedule(5, () => notice.setBackground('rgb(0 0 0 / 0)'));
        this.world.schedule(6, () => {
            notice.close();
            notice.setBackground('#000');
        });
    }

    public onMutation(packet: WorldMutationS2CPacket) {
        this.world?.applyElement(packet.mutation);
    }

    public onStageChange(packet: StageChangeS2CPacket): void {
        if (!this.world) return;
        this.world.events.emit(new StageEnter(this.world, packet.stage));
    }

    public sendCommand(input: string): boolean {
        const command = input.startsWith('/') ? input.slice(1) : input;
        if (this.parse(command).exceptions.size === 0) {
            this.send(new CommandExecutionC2SPacket(command));
            return true;
        }
        return false;
    }

    public parse(command: string) {
        return this.commandDispatcher.parse(command, this.client.commandSource);
    }

    public getPlayerList() {
        return this.playerProfiles.values();
    }

    public ping() {
        this.latency.onPing();
        this.send(PingC2SPacket.INSTANCE);
    }

    public getLatency(): number {
        return this.latency.getLatency();
    }

    public override clear(): void {
        super.clear();

        clearInterval(this.pingInterval);
        this.playerProfiles.clear();
        this.world = null;
    }
}

import type {NovaFlightServer} from "../../NovaFlightServer.ts";
import type {UUID} from "../../../type/types.ts";
import type {ParseResults} from "../../../brigadier/ParseResults.ts";
import type {ServerCommandSource} from "../../command/ServerCommandSource.ts";
import type {ServerWorld} from "../../ServerWorld.ts";
import type {ServerConnection} from "../ServerConnection.ts";
import type {AcceptTeleportC2SPacket} from "../../../network/packet/c2s/AcceptTeleportC2SPacket.ts";
import {isDev} from "../../../configs/RuntimeConfig.ts";
import {MAX_I32} from "../../../utils/math/numeric.ts";
import {PlayerFinishLoginC2SPacket} from "../../../network/packet/c2s/PlayerFinishLoginC2SPacket.ts";
import {PlayerMoveC2SPacket} from "../../../network/packet/c2s/PlayerMoveC2SPacket.ts";
import {PlayerInputC2SPacket} from "../../../network/packet/c2s/PlayerInputC2SPacket.ts";
import {PlayerSwitchSlotC2SPacket} from "../../../network/packet/c2s/PlayerSwitchSlotC2SPacket.ts";
import {PlayerUnlockTechC2SPacket} from "../../../network/packet/c2s/PlayerUnlockTechC2SPacket.ts";
import {ServerPlayerEntity} from "../../entity/ServerPlayerEntity.ts";
import {PlayerFireC2SPacket} from "../../../network/packet/c2s/PlayerFireC2SPacket.ts";
import {EntityBatchSpawnS2CPacket} from "../../../network/packet/s2c/EntityBatchSpawnS2CPacket.ts";
import {EntityNbtS2CPacket} from "../../../network/packet/s2c/EntityNbtS2CPacket.ts";
import {PlayerResetAllTechC2SPacket} from "../../../network/packet/c2s/PlayerResetAllTechC2SPacket.ts";
import {CommandExecutionC2SPacket} from "../../../network/packet/c2s/CommandExecutionC2SPacket.ts";
import {GameProfile} from "../../entity/GameProfile.ts";
import {ServerCommonHandler} from "./ServerCommonHandler.ts";
import {ChatMessageC2SPacket} from "../../../network/packet/c2s/ChatMessageC2SPacket.ts";
import {PlayerReloadC2SPacket} from "../../../network/packet/c2s/PlayerReloadC2SPacket.ts";
import {BaseWeapon} from "../../../item/weapon/BaseWeapon/BaseWeapon.ts";
import {EntitySpawnS2CPacket} from "../../../network/packet/s2c/EntitySpawnS2CPacket.ts";
import {PlayerResetTechC2SPacket} from "../../../network/packet/c2s/PlayerResetTechC2SPacket.ts";
import {GameMessageS2CPacket} from "../../../network/packet/s2c/GameMessageS2CPacket.ts";
import {ConnectionState} from "../../../network/ConnectionState.ts";
import {BlockChangeC2SPacket} from "../../../network/packet/c2s/BlockChangeC2SPacket.ts";
import {BlockChangeS2CPacket} from "../../../network/packet/s2c/BlockChangeS2CPacket.ts";
import {World} from "../../../world/World.ts";
import {BatchBlockChangesPacket} from "../../../network/packet/common/BatchBlockChangesPacket.ts";
import {FireSpecialC2SPacket} from "../../../network/packet/c2s/FireSpecialC2SPacket.ts";
import {PlayerInventorySwapC2SPacket} from "../../../network/packet/c2s/PlayerInventorySwapC2SPacket.ts";
import {SetPlayerInventoryS2CPacket} from "../../../network/packet/s2c/SetPlayerInventoryPacket.ts";
import {Vec2} from "../../../utils/math/Vec2.ts";
import {PositionMoveRotation} from "../../../network/packet/common/PositionMoveRotation.ts";
import {PlayerPositionS2CPacket} from "../../../network/packet/s2c/PlayerPositionS2CPacket.ts";
import {RequestTeleportC2SPacket} from "../../../network/packet/c2s/RequestTeleportC2SPacket.ts";
import {EntityAttributes} from "../../../entity/attribute/EntityAttributes.ts";
import {ServerTechManager} from "../../tech/ServerTechManager.ts";
import {PlayerProfilesS2CPacket} from "../../../network/packet/s2c/PlayerProfilesS2CPacket.ts";
import {UnlockTechEntry} from "../../../event/events/UnlockTechEntry.ts";
import {ServerProperties} from "../../ServerProperties.ts";

export class ServerPlayHandler extends ServerCommonHandler {
    private readonly player: ServerPlayerEntity;
    private readonly world: ServerWorld;
    private readonly afk: number;

    private playerMove: PlayerMoveC2SPacket | null = null;
    private moveTimes: number = 0;
    private awaitingTeleport: number = 0;
    private awaitingPosition: Vec2 | null = null;

    private messageCooldown: number = 0;

    public constructor(server: NovaFlightServer, connection: ServerConnection, player: ServerPlayerEntity) {
        super(server, connection);

        this.player = player;
        player.networkHandler = this;
        this.world = server.world!;
        this.afk = ServerProperties.PLAYER_AFK_TIMEOUT.get();
    }

    public override tick(): void {
        if (!this.isHost()) {
            this.connection.checkActivate(this.afk);
        }

        if (this.messageCooldown > 0) this.messageCooldown--;

        if (this.playerMove) {
            this.applyPlayerMove(this.playerMove);
            this.playerMove = null;
            this.moveTimes = 0;
        }
    }

    protected override playerProfile(): GameProfile {
        return this.player.profile();
    }

    public override onDisconnected() {
        const profile = this.playerProfile();

        this.broadcast(new GameMessageS2CPacket(`\x1b[32m${profile.name}\x1b[0m leave the game`));
        this.server.playerManager.removePlayer(this.player);
        super.onDisconnected();
    }

    public onPlayerFinishLogin(_: PlayerFinishLoginC2SPacket) {
        const uuid: UUID = this.playerProfile().clientId;
        if (!this.server.playerManager.hasPlayer(uuid)) {
            return;
        }

        this.send(EntityNbtS2CPacket.create(this.player));
        const players = this.world.getPlayers();
        this.send(PlayerProfilesS2CPacket.create(players));

        const entities = this.world.getEntities()
            .iter()
            .filter(e => e !== this.player);
        ServerCommonHandler.buildBatch(entities, EntitySpawnS2CPacket.create, EntityBatchSpawnS2CPacket.new)
            .forEach(packet => this.send(packet));

        const blocks = this.world.getMap().getNonAirBlocksGen();
        ServerCommonHandler.buildBatchWithEst(blocks, () => 9, BatchBlockChangesPacket.from)
            .forEach(packet => this.send(packet));
    }

    public override forceDisconnect() {
        if (this.connection.shouldRemove()) return;
        super.forceDisconnect();
    }

    public onPlayerMove(packet: PlayerMoveC2SPacket) {
        if (this.moveTimes > 5) {
            console.warn(`[Server] Player ${this.playerProfile()} move too fast`);
        }

        this.playerMove = packet;
        this.moveTimes++;
    }

    private applyPlayerMove(packet: PlayerMoveC2SPacket) {
        if (packet.changePosition) {
            const speedMultiplier = this.player.getAttributeValue(EntityAttributes.GENERIC_MOVEMENT_SPEED);
            const speed = this.player.getMovementSpeed() * speedMultiplier;
            this.player.updateVelocity(speed, packet.dx, packet.dy);
        }

        if (packet.changeYaw) {
            this.player.setClampYaw(packet.yaw, 0.3926875);
        }
    }

    public onAcceptTeleport(packet: AcceptTeleportC2SPacket) {
        if (packet.id !== this.awaitingTeleport) return;
        if (this.awaitingPosition === null) {
            this.disconnect('network.disconnect.invalid_player_movement');
            return;
        }

        this.player.snapTo(this.awaitingPosition.x, this.awaitingPosition.y, this.player.getYaw());
        this.player.setVelocity(0, 0);
        this.awaitingPosition = null;
    }

    public teleport(x: number, y: number, yaw: number) {
        if (++this.awaitingTeleport === MAX_I32) {
            this.awaitingTeleport = 0;
        }

        this.player.snapTo(x, y, yaw);
        this.player.setVelocity(0, 0);
        this.awaitingPosition = this.player.position();

        const change = new PositionMoveRotation(new Vec2(x, y), Vec2.ZERO, yaw);
        this.send(new PlayerPositionS2CPacket(this.awaitingTeleport, change));
    }

    public onRequestTeleport(packet: RequestTeleportC2SPacket) {
        if (isDev) this.teleport(packet.position.x, packet.position.y, this.player.getYaw());
        else this.teleport(this.player.getX(), this.player.getY(), this.player.getYaw());
    }

    public onPlayerInput(packet: PlayerInputC2SPacket): void {
        this.player.handlerInput(packet.action);
    }

    public onPlayerSwitchSlot(packet: PlayerSwitchSlotC2SPacket): void {
        this.player.setCurrentItem(packet.slot);
    }

    public onPlayerInventorySwap(packet: PlayerInventorySwapC2SPacket): void {
        const inventory = this.player.getInventory();
        if (!inventory.validateSlot(packet.from) || !inventory.validateSlot(packet.to)) {
            return;
        }

        const itemA = inventory.getItem(packet.from);
        const itemB = inventory.getItem(packet.to);
        inventory.setItem(packet.to, itemA);
        inventory.setItem(packet.from, itemB);

        this.send(new SetPlayerInventoryS2CPacket(packet.to, itemA));
        this.send(new SetPlayerInventoryS2CPacket(packet.from, itemB));
    }

    public onPlayerFire(packet: PlayerFireC2SPacket): void {
        this.player.setFiring(packet.start);
    }

    public onPlayerFireSpecial(packet: FireSpecialC2SPacket): void {
        this.player.fireSpecials(packet.item);
    }

    public onPlayerReload(_: PlayerReloadC2SPacket): void {
        const stack = this.player.getCurrentItem();
        const item = stack.getItem();
        if (item instanceof BaseWeapon) {
            item.onReload(this.player, stack);
        }
    }

    public onUnlockTech(packet: PlayerUnlockTechC2SPacket): void {
        if (this.player.getTechs().unlock(packet.tech)) {
            ServerTechManager.apply(packet.tech, this.player);
            this.world.events.emit(new UnlockTechEntry(packet.tech));
        }
    }

    public onAllTechRest(_: PlayerResetAllTechC2SPacket): void {
        this.player.getTechs().resetAllTech();
    }

    public onTechRest(packet: PlayerResetTechC2SPacket): void {
        this.player.getTechs().resetTech(packet.entry);
    }

    public onPlaceBlock(packet: BlockChangeC2SPacket): void {
        if (packet.x < 0 || packet.x > World.MAP_WIDTH ||
            packet.y < 0 || packet.y > World.MAP_HEIGHT) {
            this.send(new BlockChangeS2CPacket(0, packet.x, packet.y));
            return;
        }

        this.world.getMap().set(packet.x, packet.y, packet.block);
        this.broadcast(new BlockChangeS2CPacket(packet.block, packet.x, packet.y));
    }

    public onBatchChanges(packet: BatchBlockChangesPacket): void {
        const map = this.world.getMap();
        const changes = packet
            .filter((_, x, y) =>
                x > 0 &&
                x < World.MAP_WIDTH &&
                y > 0 &&
                y < World.MAP_HEIGHT
            );
        changes.foreach((type, x, y) => map.set(x, y, type));
        this.broadcast(changes);
    }

    public onCommandExecution(packet: CommandExecutionC2SPacket): void {
        if (this.validateMessage(packet.command)) {
            this.executeCommand(packet.command, this.player.getCommandSource());
            this.checkForSpam();
        }
    }

    private checkForSpam() {
        this.messageCooldown += 20;
        if (this.messageCooldown > 200 && !this.isHost()) {
            this.forceDisconnect();
        }
    }

    public onChatMessage(packet: ChatMessageC2SPacket): void {
        const message = packet.msg;
        if (message.length <= 64) {
            const name = this.playerProfile().name;
            this.broadcast(new GameMessageS2CPacket(`[${name}] ${message}`));
        }
        this.checkForSpam();
    }

    private executeCommand(command: string, source: ServerCommandSource): void {
        const result = this.parse(command, source);
        this.server.serverCommandManager.execute(result, command);
    }

    private parse(command: string, source: ServerCommandSource): ParseResults<ServerCommandSource> {
        const dispatcher = this.server.serverCommandManager.getDispatcher();
        return dispatcher.parse(command, source);
    }

    private validateMessage(command: string): boolean {
        if (ServerPlayHandler.hasIllegalCharacter(command)) {
            this.disconnect(ServerCommonHandler.ILLEGAL_CHARACTER);
            return false;
        }

        return true;
    }

    private static hasIllegalCharacter(message: string): boolean {
        for (let i = 0; i < message.length; i++) {
            const c = message.charCodeAt(i);
            if (c != 167 && c >= 32 && c != 127) continue;
            return true;
        }

        return false;
    }

    public getPhase(): ConnectionState {
        return ConnectionState.PLAY;
    }
}
import type {ServerCommandSource} from "../../server/command/ServerCommandSource.ts";
import type {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import type {UUID} from "../../type/types.ts";
import type {CommandContext} from "../../brigadier/context/CommandContext.ts";
import {argument, literal} from "../../brigadier/builder/CommandNodeBuilder.ts";
import {uuidFromString} from "../../utils/net/uuid_util.ts";
import {sleep} from "../../utils/util.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {PlayerSelectorArgumentType} from "../argument/PlayerSelectorArgumentType.ts";
import {CommandUtil} from "../CommandUtil.ts";
import {FakePlayer} from "../../server/entity/FakePlayer.ts";
import {GameProfile} from "../../server/entity/GameProfile.ts";
import {FakeConnection} from "../../server/network/FakeConnection.ts";
import {Log} from "../../utils/Log.ts";
import {PendingSpawn} from "../../server/network/handler/PendingSpawn.ts";

export class PlayerCommand {
    public static registry<T extends ServerCommandSource>(dispatcher: CommandDispatcher<T>) {
        dispatcher.registry(
            literal<T>('player')
                .then(
                    argument<T, string>('name', PlayerSelectorArgumentType.selector())
                        .then(
                            literal<T>('spawn')
                                .executes(async ctx => {
                                    if (isClient) return;
                                    const name = CommandUtil.assert(ctx, 'name', String);
                                    const uuid: UUID = await uuidFromString(name);

                                    const manager = ctx.source.server.playerManager;
                                    if (manager.hasLogin(uuid)) {
                                        ctx.source.outPut.sendMessage(`Player "${name}" already exist`);
                                        return;
                                    }

                                    const profile = new GameProfile(0, uuid, name);
                                    const spawn = new PendingSpawn(ctx.source.server, profile);
                                    try {
                                        // give time to leave
                                        await sleep(1000);
                                        await spawn.start();
                                        if (!spawn.ready()) {
                                            ctx.source.outPut.sendMessage(`spawn aborted`);
                                            return;
                                        }

                                        // create fake player resources
                                        const connection = new FakeConnection(uuid);
                                        const player = spawn.spawn(connection, FakePlayer);
                                        const pos = ctx.source.position;
                                        if (player) player.snapTo(pos.x, pos.y, ctx.source.yaw);
                                    } catch (err) {
                                        Log.error(err);
                                        ctx.source.outPut.sendMessage(`spawn fail`);
                                    } finally {
                                        spawn.close();
                                    }
                                })
                        )
                        .then(
                            literal<T>('kill')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const name = CommandUtil.assert(ctx, 'name', String);
                                    const manager = ctx.source.server.playerManager;
                                    const player = manager.getPlayerByName(name);
                                    if (player instanceof FakePlayer) {
                                        manager.removePlayer(player);
                                    } else {
                                        ctx.source.outPut.sendMessage(`Player "${name}" is not a fake player`);
                                    }
                                })
                        )
                        .then(
                            literal<T>('fire')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const player = getFakePlayer(ctx);
                                    if (player) player.setFiring(!player.wasFiring);
                                })
                        )
                        .then(
                            literal<T>('switch_main')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const player = getFakePlayer(ctx);
                                    if (player) player.switchWeapon(1);
                                })
                        )
                        .then(
                            literal<T>('look')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const player = getFakePlayer(ctx);
                                    if (!player) return;
                                    player.setYaw(ctx.source.yaw);
                                })
                        )
                        .then(
                            literal<T>('debug_mode')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const player = getFakePlayer(ctx);
                                    if (player) player.setDevMode(!player.isDevMode());
                                })
                        )
                        .then(
                            literal<T>('tp')
                                .executes(ctx => {
                                    if (isClient) return;
                                    const player = getFakePlayer(ctx);
                                    if (player) player.setPositionByVec(ctx.source.position);
                                })
                        )
                )
                .requires(source => {
                    return source.hasPermissionLevel(8);
                })
        );
    }
}

function getFakePlayer<T extends ServerCommandSource>(ctx: CommandContext<T>, name?: string) {
    name = name ?? CommandUtil.assert(ctx, 'name', String);
    const manager = ctx.source.server.playerManager;
    const player = manager.getPlayerByName(name);
    return player instanceof FakePlayer ? player : null;
}
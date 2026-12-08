import type {ServerCommandSource} from "../../server/command/ServerCommandSource.ts";
import type {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import type {EntitySelector} from "../EntitySelector.ts";
import type {ServerPlayerEntity} from "../../server/entity/ServerPlayerEntity.ts";
import type {UUID} from "../../type/types.ts";
import type {CommandOutput} from "../../server/command/CommandOutput.ts";
import type {CommandContext} from "../../brigadier/context/CommandContext.ts";
import {argument, literal} from "../../brigadier/builder/CommandNodeBuilder.ts";
import {isValidUUID} from "../../utils/uuid_util.ts";
import {fingerprintHex, formatFingerprint} from "../../network/crypto/IdentityAuth.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {workerIPC} from "../../worker/itc/WorkerRequest.ts";
import {NormalStringArgumentType} from "../argument/NormalStringArgumentType.ts";
import {CommandUtil} from "../CommandUtil.ts";
import {PlayerLogin} from "../../server/storage/PlayerLogin.ts";
import {ServerStorage} from "../../server/storage/ServerStorage.ts";
import {EntitySelectorArgumentType} from "../argument/EntitySelectorArgumentType.ts";
import {BoolArgumentType} from "../argument/BoolArgumentType.ts";
import {RelayActionBuilder} from "../../server/network/RelayActionBuilder.ts";
import {Log} from "../../utils/Log.ts";
import {ServerEncryptNetBus} from "../../server/network/bus/ServerEncryptNetBus.ts";
import {BaseDirectory} from "@tauri-apps/api/path";

export class LoginCommand {
    public static registry<T extends ServerCommandSource>(dispatcher: CommandDispatcher<T>) {
        dispatcher.registry(
            literal<T>('login')
                .then(
                    literal<T>('un_registry')
                        .then(
                            literal<T>('player')
                                .then(
                                    argument<T, EntitySelector>('player', EntitySelectorArgumentType.player())
                                        .executes(ctx => {
                                            if (isClient) return;
                                            const selector = CommandUtil.assertSelector(ctx, 'player');
                                            const player = selector.getPlayer(ctx.source) as ServerPlayerEntity;
                                            void this.doUnregister(ctx.source.outPut, player.profile().clientId);
                                        })
                                )
                        )
                        .then(
                            literal<T>('uuid')
                                .then(
                                    argument<T, string>('uuid', NormalStringArgumentType.normalString())
                                        .executes(ctx => {
                                            if (isClient) return;
                                            const uuid = CommandUtil.assert(ctx, 'uuid', String);
                                            if (!isValidUUID(uuid)) {
                                                ctx.source.outPut.sendMessage('invalid uuid');
                                                return;
                                            }

                                            void this.doUnregister(ctx.source.outPut, uuid);
                                        })
                                )
                        )
                )
                .then(
                    literal<T>('accept_connect')
                        .then(
                            argument<T, boolean>('open', BoolArgumentType.bool())
                                .executes(ctx => {
                                    if (isClient) return;
                                    const bl = CommandUtil.assert(ctx, 'open', Boolean);
                                    ctx.source.server.networkBus.action(RelayActionBuilder.acceptConn(bl));
                                    ctx.source.outPut.sendMessage(`Announce relay ${bl ? 'accept' : 'reject'} new connect`);
                                })
                        )
                )
                .then(
                    literal<T>('all_registry')
                        .executes(async ctx => {
                            if (isClient) return;

                            const result = await ServerStorage.DB.getAll<any>('account');
                            if (result.isErr()) {
                                Log.error(result.unwrapErr());
                                ctx.source.outPut.sendMessage('\x1b[33mFail to get accounts');
                                return;
                            }

                            const records = result
                                .unwrap()
                                .map(r => String(r.uuid));
                            if (records.length <= 16) {
                                ctx.source.outPut.sendMessage(records.join('\n'));
                                return;
                            }

                            const buffer = new TextEncoder().encode(records.join('\r\n')).buffer;
                            await workerIPC.require('write_file', {
                                path: 'players.txt',
                                data: buffer,
                                baseDir: BaseDirectory.AppLocalData,
                                options: {create: true},
                            }, {transfer: [buffer], silent: true});
                            ctx.source.outPut.sendMessage(`\x1b[32mResult over then 16, dump them to "players.txt"`);
                        })
                )
                .then(
                    literal<T>('fingerprint')
                        .executes(async ctx => {
                            if (isClient) return;
                            const bus = LoginCommand.getBus(ctx);
                            if (!bus) return;

                            const identity = bus.identity.publicKey();
                            const hex = await fingerprintHex(identity);
                            const format = formatFingerprint(hex);
                            ctx.source.outPut.sendMessage(`Fingerprint of this server is "${format}"`);
                        })
                )
                .requires(source => {
                    return source.hasPermissionLevel(9);
                })
        );
    }

    private static async doUnregister(output: CommandOutput, uuid: UUID) {
        const result = await PlayerLogin.unRegistry(ServerStorage.DB, uuid);
        if (result.isErr()) {
            output.sendMessage(String(result.unwrapErr()));
            return;
        }
        output.sendMessage(`UnRegistry "${uuid}"`);
    }

    private static getBus<T extends ServerCommandSource>(ctx: CommandContext<T>) {
        const bus = ctx.source.server.networkBus;
        if (bus instanceof ServerEncryptNetBus) {
            return bus;
        }
        ctx.source.outPut.sendMessage('\x1b[33mChannel not encrypted');
        return null;
    }
}
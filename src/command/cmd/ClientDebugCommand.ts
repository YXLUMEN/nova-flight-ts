import type {ClientCommandSource} from "../../client/command/ClientCommandSource.ts";
import type {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import type {CommandContext} from "../../brigadier/context/CommandContext.ts";
import {argument, literal} from "../../brigadier/builder/CommandNodeBuilder.ts";
import {ISOTime} from "../../utils/time.ts";
import {IntArgumentType} from "../argument/IntArgumentType.ts";
import {CommandUtil} from "../CommandUtil.ts";

export class ClientDebugCommand {
    public static registry<T extends ClientCommandSource>(dispatcher: CommandDispatcher<T>) {
        dispatcher.registry(
            literal<T>('client_debug')
                .then(
                    literal<T>('chat')
                        .then(
                            argument<T, number>('count', IntArgumentType.int())
                                .executes(ClientDebugCommand.sendChat)
                        )
                        .executes(ClientDebugCommand.sendChat)
                )
                .then(
                    literal<T>('time')
                        .executes(ctx => ctx.source.addMessage(ISOTime()))
                )
        )
    }

    private static sendChat<T extends ClientCommandSource>(ctx: CommandContext<T>) {
        const count = CommandUtil.option(ctx, 'count', Number) ?? 1;

        for (let i = 0; i < count; i++) {
            ctx.source.addMessage(`\x1b[90m${i} debug message`);
        }
    }
}
import type {ServerCommandSource} from "../../server/command/ServerCommandSource.ts";
import type {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import type {EntitySelector} from "../EntitySelector.ts";
import {argument, literal} from "../../brigadier/builder/CommandNodeBuilder.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {EntitySelectorArgumentType} from "../argument/EntitySelectorArgumentType.ts";
import {CommandUtil} from "../CommandUtil.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";

export class EntityDataCommand {
    public static registry<T extends ServerCommandSource>(dispatcher: CommandDispatcher<T>) {
        dispatcher.registry(
            literal<T>('data')
                .then(
                    argument<T, EntitySelector>('entity', EntitySelectorArgumentType.entity())
                        .executes(ctx => {
                            if (isClient) return;
                            const selector = CommandUtil.assertSelector(ctx, 'entity');
                            const entity = selector.getEntity(ctx.source);
                            const nbt = entity.writeNBT(new NbtCompound());
                            ctx.source.outPut.sendMessage(nbt.toSNBT(true, true));
                        })
                )
                .requires(source => {
                    return source.hasPermissionLevel(6);
                })
        );
    }
}
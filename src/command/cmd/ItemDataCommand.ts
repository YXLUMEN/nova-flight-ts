import type {ServerCommandSource} from "../../server/command/ServerCommandSource.ts";
import type {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import type {EntitySelector} from "../EntitySelector.ts";
import {argument, literal} from "../../brigadier/builder/CommandNodeBuilder.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {CommandUtil} from "../CommandUtil.ts";
import {EntitySelectorArgumentType} from "../argument/EntitySelectorArgumentType.ts";
import {ItemCodec} from "../../item/ItemCodec.ts";
import type {ItemStack} from "../../item/ItemStack.ts";
import type {CommandOutput} from "../../server/command/CommandOutput.ts";
import {IntArgumentType} from "../argument/IntArgumentType.ts";

export class ItemDataCommand {
    public static registry<T extends ServerCommandSource>(dispatcher: CommandDispatcher<T>) {
        dispatcher.registry(
            literal<T>('item')
                .then(
                    argument<T, EntitySelector>('player', EntitySelectorArgumentType.player())
                        .executes(ctx => {
                            if (isClient) return;
                            const selector = CommandUtil.assertSelector(ctx, 'player');
                            const player = selector.getPlayer(ctx.source);
                            const stack = player.getCurrentItem();
                            this.load(stack, ctx.source.outPut);
                        })
                        .then(
                            argument<T, number>('slot', IntArgumentType.int())
                                .executes(ctx => {
                                    if (isClient) return;
                                    const selector = CommandUtil.assertSelector(ctx, 'player');
                                    const player = selector.getPlayer(ctx.source);
                                    const slot = CommandUtil.assert(ctx, 'slot', Number);
                                    const stack = player.getInventory().getItem(slot);
                                    this.load(stack, ctx.source.outPut);
                                })
                        )
                )
                .requires(source => {
                    return source.hasPermissionLevel(6);
                })
        );
    }

    private static load(stack: ItemStack, output: CommandOutput) {
        if (stack.isEmpty()) {
            output.sendMessage('not item found');
            return;
        }

        const result = ItemCodec.CODEC.encodeStart(stack);
        if (result.isErr()) {
            output.sendMessage(result.message());
            return;
        }
        output.sendMessage(result.unwrap().toSNBT(true, true));
    }
}
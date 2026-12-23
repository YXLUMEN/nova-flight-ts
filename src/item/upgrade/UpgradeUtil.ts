import type {ItemStack} from "../ItemStack.ts";
import type {Consumer} from "../../type/types.ts";
import {ItemUpgrades, type MutableItemUpgrades} from "./ItemUpgrades.ts";
import {DataComponents} from "../../component/DataComponents.ts";

export class UpgradeUtil {
    public static update(stack: ItemStack, consumer: Consumer<MutableItemUpgrades>) {
        const old = stack.get(DataComponents.UPGRADES);
        if (!old) return ItemUpgrades.EMPTY;

        const mutable = new ItemUpgrades.Mutable(old);
        consumer(mutable);
        const upgrades = mutable.freeze();
        stack.set(DataComponents.UPGRADES, upgrades);
        return upgrades;
    }

    public static resolve(_stack: ItemStack,) {
    }
}
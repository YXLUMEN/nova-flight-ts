import type {NbtSerializable} from "../../nbt/NbtSerializable.ts";
import type {Tech} from "./Tech.ts";
import type {Holder} from "../../registry/Holder.ts";

export interface TechTree extends NbtSerializable {
    unlock(tech: Holder<Tech>): boolean;

    forceUnlock(tech: Holder<Tech>): void;

    isUnlocked(tech: Holder<Tech>): boolean;

    resetTech(entry: Holder<Tech>): void;

    resetAllTech(): void;

    unloadedTechCount(): number;

    destroy(): void;
}
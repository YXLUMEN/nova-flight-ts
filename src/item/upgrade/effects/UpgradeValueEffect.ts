import type {Random} from "../../../utils/math/random/Random.ts";

export interface UpgradeValueEffect {
    apply(level: number, random: Random, value: number): void;
}
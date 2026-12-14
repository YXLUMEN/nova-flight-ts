import type {Random} from "../utils/math/random/Random.ts";
import type {World} from "./World.ts";
import {RandomXor} from "../utils/math/random/RandomXor.ts";
import {SeedScope} from "./SeedScope.ts";
import {RandomXor32} from "../utils/math/random/RandomXor32.ts";

export class WorldRandom {
    public readonly mutation: Random;
    public readonly bullet: Random; // xor32
    public readonly boss: Random;
    public readonly entity: Random;
    public readonly battle: Random;
    public readonly item: Random;

    public constructor(world: World) {
        const seed = world.seed;
        this.mutation = new RandomXor(seed, SeedScope.WORLD_MUTATION);
        this.bullet = new RandomXor32(seed, SeedScope.WORLD_BULLET);
        this.boss = new RandomXor(seed, SeedScope.BOSS);
        this.entity = new RandomXor(seed, SeedScope.WORLD_ENTITY);
        this.battle = new RandomXor(seed, SeedScope.BATTLE);
        this.item = new RandomXor(seed, SeedScope.ITEM);
    }
}
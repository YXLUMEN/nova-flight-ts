import type {Seed} from "./Seed.ts";
import {Random} from "./Random.ts";

export class RandomXor32 extends Random {
    private state: number;

    public constructor(seed: number);
    public constructor(seed: Seed, stream?: number);
    public constructor(seed: Seed | number, stream?: number) {
        super();
        const state = typeof seed === 'number' ? seed : seed.expand(1, stream)[0];
        console.assert(state !== 0, 'Xor32 seed can not be 0');
        this.state = (state || 1) | 0;
    }

    public next(): number {
        let x = this.state;
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        this.state = x;
        return x >>> 0;
    }
}
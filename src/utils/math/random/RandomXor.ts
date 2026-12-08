import type {Seed} from "./Seed.ts";
import {Random} from "./Random.ts";
import {rotl} from "../math.ts";

export class RandomXor extends Random {
    private readonly state: Uint32Array;

    public constructor(seed: Uint32Array<ArrayBuffer>);
    public constructor(seed: Seed, stream?: number);
    public constructor(seed: Seed | Uint32Array<ArrayBuffer>, stream?: number) {
        super();
        if (seed instanceof Uint32Array) {
            if (seed.length !== 4) throw new Error('xoshiro128** need 4xu32 array');
            this.state = seed.slice();
        } else {
            // Expand a 96-bit seed into 4×u32 (required for xoshiro128**)
            this.state = seed.expand(4, stream);
        }
        if (this.state.every(v => v === 0)) this.state[0] = 1;
    }

    public next(): number {
        const s = this.state;
        const result = (Math.imul(rotl(Math.imul(s[1], 5) >>> 0, 7), 9)) >>> 0;
        const t = (s[1] << 9) >>> 0;
        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];
        s[2] ^= t;
        s[3] = rotl(s[3], 11) >>> 0;
        return result;
    }
}

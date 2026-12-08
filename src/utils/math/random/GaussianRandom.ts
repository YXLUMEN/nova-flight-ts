import type {Random} from "./Random.ts";
import {RandomBuiltin} from "./RandomBuiltin.ts";

export class GaussianRandom {
    private readonly random: Random;
    private spare: number | null = null;

    public constructor(random?: Random) {
        this.random = random ?? new RandomBuiltin();
    }

    public nextGaussian(mean = 0, stddev = 1): number {
        if (this.spare !== null) {
            const value = this.spare;
            this.spare = null;
            return mean + stddev * value;
        }

        const random = this.random;
        let u: number, v: number, s: number;
        do {
            u = random.nextDouble() * 2 - 1; // [-1,1)
            v = random.nextDouble() * 2 - 1;
            s = u * u + v * v;
        } while (s === 0 || s >= 1);

        const mul = Math.sqrt(-2.0 * Math.log(s) / s);
        this.spare = v * mul;
        return mean + stddev * (u * mul);
    }
}

import {shuffleArray} from "../math.ts";
import {Random} from "./Random.ts";

export class RandomBuiltin extends Random {
    public override next(): number {
        return (Math.random() * 0x100000000) >>> 0;
    }

    public override nextDouble(): number {
        return Math.random();
    }

    public override nextFloat(): number {
        return Math.random();
    }

    public override nextIntBelow(bound: number): number {
        if (!Number.isInteger(bound) || bound <= 0 || bound > 0x100000000) {
            throw new TypeError(`bound must be an integer in [1, 2^32], got ${bound}`);
        }
        return Math.floor(Math.random() * bound);
    }

    public override pick<T>(arr: readonly T[]): T {
        if (arr.length === 0) {
            throw new Error('pick() requires a non-empty array');
        }
        return arr[this.nextInt(0, arr.length - 1)];
    }

    public override shuffleInplace<T>(arr: T[]): T[] {
        return shuffleArray(arr);
    }
}
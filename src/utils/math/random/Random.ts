import {Seed} from "./Seed.ts";

export abstract class Random {
    /** next u32 (0 – 2^32-1) */
    public abstract next(): number;

    public nextFloat(): number {
        return (this.next() >>> 0) / 0x100000000;
    }

    /** Uniform [0,1), 53-bit precision */
    public nextDouble(): number {
        // hi takes 27 bits, lo takes 26 bits, totaling 53 bits; the weight must be 2^26
        const hi = this.next() >>> 0;
        const lo = this.next() >>> 0;
        return ((hi >>> 5) * 0x4000000 + (lo >>> 6)) / 0x20000000000000;
    }

    public nextBool(probability: number = 0.5): boolean {
        // throw when NaN
        if (!(probability >= 0)) {
            throw new RangeError(`probability must be a number in [0, 1], got ${probability}`);
        }
        if (probability <= 0) return false;
        if (probability >= 1) return true;
        return this.nextDouble() < probability;
    }

    public nextIntBelow(bound: number): number {
        if (!Number.isInteger(bound) || bound <= 0 || bound > 0x100000000) {
            throw new TypeError(`bound must be an integer in [1, 2^32], got ${bound}`);
        }

        // 2^n quick path, 2^n-1 slowdown ~4%
        if ((bound & (bound - 1)) === 0) {
            return ((this.next() >>> 0) & (bound - 1)) >>> 0;
        }

        // Discard values falling within the range of [limit, 2^32) so that limit is divisible by bound
        const limit = 0x100000000 - (0x100000000 % bound);
        let v = this.next() >>> 0;
        while (v >= limit) {
            v = this.next() >>> 0;
        }
        return v % bound;
    }

    public nextInt(min: number, max: number): number {
        if (!Number.isInteger(min) || !Number.isInteger(max)) {
            throw new TypeError(`bounds must be integers, got (${min}, ${max})`);
        }
        if (max < min) {
            throw new RangeError(`requires min <= max, got (${min}, ${max})`);
        }
        const span = max - min;
        if (span >= 0x100000000) {
            throw new RangeError(`span must be < 2^32, got (${min}, ${max})`);
        }
        return min + this.nextIntBelow(span + 1);
    }

    public range(min: number, max: number) {
        if (!(max >= min)) {
            throw new RangeError(`requires min <= max, got (${min}, ${max})`);
        }
        return min + this.nextDouble() * (max - min);
    }

    public rangeFloat(min: number, max: number) {
        if (!(max >= min)) {
            throw new RangeError(`requires min <= max, got (${min}, ${max})`);
        }
        return min + this.nextFloat() * (max - min);
    }

    public pick<T>(arr: readonly T[]): T {
        if (arr.length === 0) {
            throw new Error('pick() requires a non-empty array');
        }
        return arr[this.nextIntBelow(arr.length)];
    }

    public pickIter<T>(iterator: Iterator<T>): T | null {
        let result: T | null = null;
        let count = 0;

        let next = iterator.next();
        while (!next.done) {
            count++;
            if (this.nextFloat() < 1 / count) {
                result = next.value;
            }
            next = iterator.next();
        }

        return result;
    }

    /** Fisher–Yates inplace shuffle, no modulo bias */
    public shuffleInplace<T>(arr: T[]): T[] {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = this.nextIntBelow(i + 1);
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    public derive(): Seed {
        // Take 3 outputs to reduce the residual correlation of weak low-bit subclasses
        const words = new Uint32Array(3);
        for (let i = 0; i < words.length; i++) {
            const a = this.next() >>> 0;
            const b = this.next() >>> 0;
            words[i] = (Math.imul(a ^ (a >>> 16), 0x85EBCA6B) ^ b) >>> 0;
        }
        return new Seed(words);
    }

    /** Generate a sub-generator of the same type but unrelated to statistics from the current genre. */
    public split(): this {
        const seed = this.derive();
        const Ctor = this.constructor as new (seed: Seed, stream?: number) => this;
        return new Ctor(seed, 0);
    }
}

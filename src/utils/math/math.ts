import type {Vec2} from "./Vec2.ts";
import type {Supplier} from "../../type/types.ts";

export function clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
}

export function rand(min: number, max: number) {
    return min + Math.random() * (max - min);
}

export function randInt(min: number, max: number) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function shortUUID(len: number): string {
    return Math.random().toString(len).slice(2, 10);
}

export function squareDistVec2(a: Vec2, b: Vec2) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return dx * dx + dy * dy;
}

export function squareDist(aX: number, aY: number, bX: number, bY: number) {
    const dx = aX - bX;
    const dy = aY - bY;
    return dx * dx + dy * dy;
}

export function wrapRadians(angle: number) {
    angle = angle % (TAU);
    if (angle > Math.PI) angle -= TAU;
    if (angle < -Math.PI) angle += TAU;
    return angle;
}

export function wrappedDelta(a: number, b: number, size: number): number {
    let d = a - b;
    if (d > size / 2) d -= size;
    if (d < -size / 2) d += size;
    return d;
}

export function lerp(delta: number, start: number, end: number): number {
    return start + delta * (end - start);
}

export function lerpRadians(delta: number, start: number, end: number): number {
    return start + delta * wrapRadians(end - start);
}

export function easeOutQuad(t: number): number {
    return 1 - (1 - t) * (1 - t);
}

export function doubleEquals(a: number, b: number, epsilon = 1E-6): boolean {
    return Math.abs(a - b) <= epsilon;
}

export function frac(value: number) {
    return value - Math.floor(value);
}

export function absMax(a: number, b: number): number {
    if (a < 0.0) {
        a = -a;
    }
    if (b < 0.0) {
        b = -b;
    }
    return Math.max(a, b);
}

export function cartesian(...arrays: any[][]) {
    if (arrays.length === 0) return [[]];
    return arrays.reduce((acc, curr) =>
        acc.flatMap(a => curr.map(b => [...a, b]))
    );
}

export function shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length; i--;) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

export function assertClamp(value: number, min: number, max: number) {
    if (max < min) throw new RangeError('max must larger than min');
    if (value < min) throw new RangeError('default must larger than min');
    if (value > max) throw new RangeError('default must smaller than max');
}

// 平滑一维值噪声, 返回 [-1, 1]
export function hash1(n: number): number {
    const x = Math.sin(n * 12.9898) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
}

export function noise1(x: number): number {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f); // smoothstep 插值, 保证一阶连续
    return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

export function rotl(x: number, k: number): number {
    return ((x << k) | (x >>> (32 - k))) >>> 0;
}

export function toFixedTrim(num: number, digits: number = 2): number {
    const factor = 10 ** digits;
    return Math.round(num * factor) / factor;
}

export function mulberry32(seed: number): Supplier<number> {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function smoothstep(a: number, b: number, x: number): number {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
}

export const TAU = Math.PI * 2;
export const HALF_PI = Math.PI / 2;

export const MIN_INT = -2147483648;
export const MAX_INT = 2147483647;
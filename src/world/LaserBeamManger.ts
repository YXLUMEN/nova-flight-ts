import type {LaserBeamEffect} from "../effect/LaserBeamEffect.ts";
import {NumericType, wrappingTo} from "../utils/math/numeric.ts";

export class LaserBeamManger {
    private readonly activated = new Set<number>();
    private readonly effects = new Map<number, LaserBeamEffect>();
    private nextId = 0;

    public allocate(): number {
        const id = this.nextId;
        this.release(id);
        this.nextId = wrappingTo(id + 1, NumericType.UINT16);
        return id;
    }

    public release(id: number): void {
        this.activated.delete(id);
        const effect = this.effects.get(id);
        if (!effect) return;
        effect.kill();
        this.effects.delete(id);
    }

    public isActivated(id: number): boolean {
        return this.activated.has(id);
    }

    public markActivated(id: number): void {
        this.activated.add(id);
    }

    public get(id: number): LaserBeamEffect | undefined {
        return this.effects.get(id);
    }

    public set(id: number, effect: LaserBeamEffect): void {
        const existing = this.effects.get(id);
        if (existing && existing.isAlive()) {
            existing.kill();
        }
        this.effects.set(id, effect);
    }
}
import type {Entity} from "../../entity/Entity.ts";
import type {Vec2} from "../../utils/math/Vec2.ts";
import {HitResult, HitType} from "./HitResult.ts";

export class EntityHitResult extends HitResult {
    public readonly entity: Entity;

    public constructor(pos: Vec2, entity: Entity) {
        super(pos)
        this.entity = entity;
    }

    public static create(entity: Entity) {
        return new EntityHitResult(entity.position(), entity);
    }

    public getType(): HitType {
        return HitType.ENTITY;
    }
}
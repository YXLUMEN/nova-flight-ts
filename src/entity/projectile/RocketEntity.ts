import type {Entity} from "../Entity.ts";
import type {EntityType} from "../EntityType.ts";
import type {DamageSource} from "../damage/DamageSource.ts";
import type {EntityHitResult} from "../../world/collision/EntityHitResult.ts";
import type {BlockHitResult} from "../../world/collision/BlockHitResult.ts";
import {clamp} from "../../utils/math/math.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {World} from "../../world/World.ts";
import {ProjectileEntity} from "./ProjectileEntity.ts";
import {ExplosionVisual} from "../../world/element/explosion/ExplosionVisual.ts";
import {ExplosionConfigs} from "../../world/element/explosion/ExplosionConfigs.ts";

export class RocketEntity extends ProjectileEntity {
    public explosionRadius = 64;
    public explosionDamage = 10;

    protected behaviour: ExplosionConfigs | undefined;
    protected explodeColor = "#e3e3e3";

    private readonly maxDurability: number;
    private durability: number;

    public constructor(
        type: EntityType<RocketEntity>,
        world: World,
        owner: Entity | null,
        damage: number = 8,
        durability: number = 10,
        behaviour?: ExplosionConfigs
    ) {
        super(type, world, owner, damage);

        this.maxDurability = durability;
        this.durability = durability;
        this.behaviour = behaviour;
    }

    protected override onEntityHit(hitResult: EntityHitResult): void {
        if (isClient) return;

        const damage = this.getHitDamage();
        const sources = this.getWorld().getDamageSources();
        hitResult.entity.takeDamage(sources.projectile(this, this.getOwner()), damage);

        super.onEntityHit(hitResult);
        this.explode();
    }

    protected override onBlockHit(hitResult: BlockHitResult) {
        super.onBlockHit(hitResult);

        if (isClient) return;
        this.explode();
    }

    public override onIntercept(damage: number, source: DamageSource): void {
        this.durability = clamp(this.durability - damage, 0, this.maxDurability);
        if (this.durability === 0) {
            this.explosionDamage = 0;
            this.explode();
            super.onIntercept(damage, source);
        }
    }

    public explode(damageSource?: DamageSource) {
        this.getWorld().createExplosion(this, damageSource ?? null,
            this.getX(), this.getY(), this.explosionDamage,
            this.behaviour,
            new ExplosionVisual(this.explosionRadius, this.explodeColor, 3, 2)
        );
    }

    protected override changeColor() {
        this.color.color = '#ffaa4d';
    }
}
import type {Entity} from "./Entity.ts";
import type {Constructor} from "../type/types.ts";
import type {Comparable} from "../type/Comparable.ts";
import {Registries} from "../registry/Registries.ts";
import {Registry} from "../registry/Registry.ts";
import {Identifier} from "../registry/Identifier.ts";
import {EntityDimensions} from "./EntityDimensions.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";

export class EntityType<T extends Entity, F extends Constructor<T> = Constructor<T>> implements Comparable {
    public static readonly PACKET_CODEC = PacketCodecs.registryValue(Registries.ENTITY_TYPE);

    public readonly id: Identifier;
    public readonly factory: F;
    public readonly trackTickInterval: number;
    public readonly dimensions: EntityDimensions;

    public constructor(id: Identifier, factory: F, dimensions: EntityDimensions, trackTickInterval: number) {
        this.id = id;
        this.factory = factory;
        this.dimensions = dimensions;
        this.trackTickInterval = trackTickInterval;
        Object.freeze(this);
    }

    public static register<T extends Entity>(id: string, type: InstanceType<typeof EntityType.Builder<T>>): EntityType<T> {
        return Registry.registerReferenceById(
            Registries.ENTITY_TYPE,
            Identifier.ofVanilla(id),
            type.build(id)
        ).getValue();
    }

    public static getId(type: EntityType<any>): Identifier | null {
        return Registries.ENTITY_TYPE.getId(type);
    }

    public static get<T extends Entity>(id: string): EntityType<T> | null {
        return Registries.ENTITY_TYPE.getById(Identifier.tryParse(id));
    }

    public static build<T extends Entity>(factory: Constructor<T>) {
        return new EntityType.Builder(factory);
    }

    public create(...args: ConstructorParameters<F>): T {
        return new this.factory(this, ...args);
    }

    public toString(): string {
        return this.id.toString();
    }

    public translateKey(): string {
        return `entity.${this.toString()}`;
    }

    public equals(other: unknown): boolean {
        if (other === this) return true;
        return other instanceof EntityType ? other.id.equals(this.id) : false;
    }

    public hashCode(): number {
        return this.id.hashCode();
    }

    public static Builder = class Builder<T extends Entity> {
        private readonly factory: Constructor<T>;
        private trackTickInterval = 3;
        private dimensions = EntityDimensions.scalable(1, 1);

        public constructor(factory: Constructor<T>) {
            this.factory = factory;
        }

        public sized(width: number, height?: number) {
            this.dimensions = EntityDimensions.scalable(width, height ?? width);
            return this;
        }

        public setTrackingTickInterval(interval: number) {
            this.trackTickInterval = interval;
            return this;
        }

        public build(id: string): EntityType<Entity> {
            return new EntityType(Identifier.ofVanilla(id), this.factory, this.dimensions, this.trackTickInterval);
        }
    }
}


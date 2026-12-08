import type {Entity} from "../Entity.ts";
import type {UUID} from "../../type/types.ts";
import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {World} from "../../world/World.ts";
import type {NbtSerializable} from "../../nbt/NbtSerializable.ts";
import type {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {isClient} from "../../configs/RuntimeConfig.ts";
import {ExtraCodec} from "../../serialization/ExtraCodec.ts";

class OwnCompound implements NbtSerializable {
    private owner: Entity | null = null;
    private ownerUuid: UUID | null = null;

    public constructor(owner: Entity | null = null) {
        this.setOwner(owner);
    }

    public getOwner(world: World): Entity | null {
        if (this.owner && !this.owner.isRemoved()) {
            return this.owner;
        }
        if (isClient) return null;

        if (this.ownerUuid) {
            this.owner = (world as ServerWorld).getEntity(this.ownerUuid);
            return this.owner;
        }
        return null;
    }

    public setOwner(entity: Entity | null): void {
        if (!entity) return;
        this.ownerUuid = entity.getUUID();
        this.owner = entity;
    }

    public isOwner(entity: Entity): boolean {
        return entity.getUUID() === this.ownerUuid;
    }

    public writeNBT(nbt: NbtCompound): NbtCompound {
        if (this.ownerUuid) nbt.store('owner', ExtraCodec.UUID, this.ownerUuid);
        return nbt;
    }

    public readNBT(nbt: NbtCompound): void {
        this.ownerUuid = nbt.read('owner', ExtraCodec.UUID).getOrNull();
    }
}

export default OwnCompound
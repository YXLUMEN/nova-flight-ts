import type {Codec} from "../serialization/Codec.ts";
import type {PacketCodec} from "../network/codec/PacketCodec.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {DataComponentType} from "./DataComponentType.ts";
import {Identifier} from "../registry/Identifier.ts";
import {Registries} from "../registry/Registries.ts";
import {Codecs} from "../serialization/Codecs.ts";
import {DataResult} from "../serialization/DataResult.ts";
import {NbtCompound} from "../nbt/element/NbtCompound.ts";
import {Removed} from "./Removed.ts";

export class ComponentChange {
    public static readonly EMPTY: ComponentChanges = new Map();
    public static readonly CODEC: Codec<ComponentChanges> = Codecs.of(
        input => {
            const compound = new NbtCompound();
            for (const [type, value] of input) {
                if (type.codec === null || Removed.isRemoved(value)) continue;
                const id = Registries.DATA_COMPONENT_TYPE.getId(type);
                if (!id) continue;

                const result = type.codec.encode(value).resultOrPartial();
                if (result.isPresent()) {
                    compound.set(id.toString(), result.get());
                }
            }
            return DataResult.ok(compound);
        },
        input => {
            if (!(input instanceof NbtCompound)) {
                return DataResult.err(`Expected NbtCompound, got ${input}`);
            }
            const map: ComponentChanges = new Map();
            for (const key of input.iterKeys()) {
                const nbt = input.get(key);
                if (nbt == null) continue;

                const id = Identifier.tryParse(key);
                if (!id) continue;

                const entry = Registries.DATA_COMPONENT_TYPE.getEntryById(id);
                if (!entry) continue;

                const type = entry.getValue();
                if (type.codec === null) continue;

                const value = type.codec.decode(nbt).getOrNull();
                if (value === null) continue;
                map.set(type, value);
            }
            return DataResult.ok(map);
        }
    );

    public static readonly PACKET_CODEC: PacketCodec<ComponentChanges> = PacketCodecs.of(
        (writer, components) => {
            if (components.size === 0) {
                writer.writeVarUint(0);
                writer.writeVarUint(0);
                return;
            }

            let updateCount = 0;
            let removeCount = 0;

            for (const value of components.values()) {
                if (Removed.isNotRemoved(value)) {
                    updateCount++;
                } else {
                    removeCount++;
                }
            }

            writer.writeVarUint(updateCount);
            writer.writeVarUint(removeCount);

            for (const [type, value] of components) {
                if (Removed.isNotRemoved(value)) {
                    DataComponentType.PACKET_CODEC.encode(writer, type);
                    type.packetCodec.encode(writer, value);
                }
            }

            for (const [type, value] of components) {
                if (Removed.isRemoved(value)) {
                    DataComponentType.PACKET_CODEC.encode(writer, type);
                }
            }
        },
        reader => {
            const updateCount = reader.readVarUint();
            const removeCount = reader.readVarUint();

            if (updateCount === 0 && removeCount === 0) {
                return ComponentChange.EMPTY;
            }

            const map: ComponentChanges = new Map();

            for (let l = 0; l < updateCount; l++) {
                const componentType = DataComponentType.PACKET_CODEC.decode(reader);
                const value = componentType.packetCodec.decode(reader);
                map.set(componentType, value);
            }

            for (let l = 0; l < removeCount; l++) {
                const componentType = DataComponentType.PACKET_CODEC.decode(reader);
                map.set(componentType, Removed.INSTANCE);
            }

            return map;
        }
    );
}

export type ComponentChanges = Map<DataComponentType<any>, any>;
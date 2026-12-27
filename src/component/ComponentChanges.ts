import type {Codec} from "../serialization/Codec.ts";
import type {PacketCodec} from "../network/codec/PacketCodec.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {DataComponentType} from "./DataComponentType.ts";
import {Identifier} from "../registry/Identifier.ts";
import {Registries} from "../registry/Registries.ts";
import {Codecs} from "../serialization/Codecs.ts";
import {DataResult} from "../serialization/DataResult.ts";

export class ComponentChange {
    public static readonly EMPTY: ComponentChanges = new Map();

    public static readonly KEY: Codec<DataComponentType<any>> = Codecs.flatMap(Identifier.CODEC,
        id => {
            const entry = Registries.DATA_COMPONENT_TYPE.getById(id);
            if (!entry) {
                return DataResult.err(() => `No component with type: "${id}"`);
            }
            return entry.codec == null
                ? DataResult.err(`"${id}" is not a persistent component`)
                : DataResult.ok(entry);
        },
        type => {
            const id = Registries.DATA_COMPONENT_TYPE.getId(type);
            return id == null
                ? DataResult.err(() => `Unregistered component: "${type}"`)
                : DataResult.ok(id);
        }
    );

    public static readonly CODEC: Codec<ComponentChanges> = Codecs.map(
        Codecs.dispatchMap(this.KEY, val => val.codecOrThrow()),
        val => val.size === 0 ? ComponentChange.EMPTY : val,
        val => {
            const map = new Map();
            for (const [k, v] of val) {
                if (k.codec == null) continue;
                map.set(k, v);
            }
            return map;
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
                if (value != null) {
                    updateCount++;
                } else {
                    removeCount++;
                }
            }

            writer.writeVarUint(updateCount);
            writer.writeVarUint(removeCount);

            // null and undefined both regard as empty
            for (const [type, value] of components) {
                if (value != null) {
                    DataComponentType.PACKET_CODEC.encode(writer, type);
                    type.packetCodec.encode(writer, value);
                }
            }

            for (const [type, value] of components) {
                if (value == null) {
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
                map.set(componentType, null);
            }

            return map;
        }
    );
}

export type ComponentChanges = Map<DataComponentType<any>, any>;
import type {Comparable} from "../../type/Comparable.ts";
import type {PacketCodec} from "./PacketCodec.ts";
import type {Registry} from "../../registry/Registry.ts";
import type {IndexedIterable} from "../../utils/collection/IndexedIterable.ts";
import type {BinaryReader} from "../../serialization/BinaryReader.ts";
import type {BinaryWriter} from "../../serialization/BinaryWriter.ts";
import type {BiConsumer, Constructor, Return, Supplier, UUID} from "../../type/types.ts";
import type {RegistryEntry} from "../../registry/tag/RegistryEntry.ts";
import type {Codec} from "../../serialization/Codec.ts";
import type {NbtElement} from "../../nbt/element/NbtElement.ts";
import {empty} from "../../utils/util.ts";
import {decodeColorToHex, encodeColorHex} from "../../utils/net_util.ts";
import {MAX_I32} from "../../utils/math/numeric.ts";
import {Vec2} from "../../utils/math/Vec2.ts";
import {Optional} from "../../utils/Optional.ts";
import {NbtCompound} from "../../nbt/element/NbtCompound.ts";
import {NbtSerialization} from "../../nbt/NbtSerialization.ts";
import {NbtUnserialization} from "../../nbt/NbtUnserialization.ts";
import {NbtEnd} from "../../nbt/element/NbtEnd.ts";
import {NbtTypes} from "../../nbt/NbtTypes.ts";
import {IllegalStateError} from "../../type/errors.ts";
import {PacketCodecImpl} from "./PacketCodecImpl.ts";
import {NbtAccounter} from "../../nbt/NbtAccounter.ts";

export class PacketCodecs {
    public static readonly INT8: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeInt8(value),
        reader => reader.readInt8()
    );

    public static readonly UINT8: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeInt8(value),
        reader => reader.readUint8()
    );

    public static readonly INT16: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeInt16(value),
        reader => reader.readInt16()
    );

    public static readonly INT32: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeInt32(value),
        reader => reader.readInt32()
    );

    public static readonly UINT32: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeUint32(value),
        reader => reader.readUint32()
    );

    public static readonly FLOAT: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeFloat(value),
        reader => reader.readFloat()
    );

    public static readonly DOUBLE: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeDouble(value),
        reader => reader.readDouble()
    );

    public static readonly VAR_UINT: PacketCodec<number> = PacketCodecs.of(
        (writer, value) => writer.writeVarUint(value),
        reader => reader.readVarUint()
    );

    public static readonly BOOL: PacketCodec<boolean> = PacketCodecs.of(
        (writer, value) => writer.writeBoolean(value),
        reader => reader.readBoolean()
    );

    public static readonly STRING: PacketCodec<string> = PacketCodecs.of(
        (writer, value) => writer.writeString(value),
        reader => reader.readString()
    );

    public static readonly UUID: PacketCodec<UUID> = PacketCodecs.of(
        (writer, value) => writer.writeUUID(value),
        reader => reader.readUUID()
    );

    public static readonly NBT: PacketCodec<NbtCompound> = PacketCodecs.of(
        (writer, value) => value.write(writer),
        reader => NbtCompound.TYPE.read(reader, NbtAccounter.defaultQuota()),
    );

    public static readonly COMPACT_NBT: PacketCodec<NbtCompound> = PacketCodecs.of(
        (writer, value) => writer.pushBytes(NbtSerialization.toCompactBinary(value)),
        reader => NbtUnserialization.fromCompactBinary(reader.getBuffer())
    );

    public static readonly COLOR_HEX: PacketCodec<string> = PacketCodecs.of(
        (writer, value) => writer.writeUint32(encodeColorHex(value)),
        reader => decodeColorToHex(reader.readUint32())
    );

    public static readonly VECTOR2F: PacketCodec<Vec2> = PacketCodecs.of(
        (writer, value) => {
            writer.writeFloat(value.x);
            writer.writeFloat(value.y);
        },
        reader => new Vec2(reader.readFloat(), reader.readFloat())
    );

    public static readonly VECTOR2D: PacketCodec<Vec2> = PacketCodecs.of(
        (writer, value) => {
            writer.writeDouble(value.x);
            writer.writeDouble(value.y);
        },
        reader => new Vec2(reader.readDouble(), reader.readDouble())
    );

    public static readonly IPV4: PacketCodec<string> = PacketCodecs.of(
        (writer, value) => {
            const parts = value.split('.');
            if (parts.length !== 4) throw new SyntaxError('ipv4 syntax error');
            for (const s of parts) {
                const num = Number(s);
                if (!Number.isFinite(num)) throw new TypeError('ipv4 num must finite');
                writer.writeInt8(num);
            }
        },
        reader => {
            const parts: number[] = new Array(4).fill(0);
            for (let i = 0; i < 4; i++) {
                parts[i] = reader.readUint8();
            }
            return parts.join('.');
        }
    );

    public static readonly NEVER: PacketCodec<any> = PacketCodecs.of(empty, () => {
        throw new Error('This packet is uncallable');
    });

    public static of<T>(
        encoder: BiConsumer<BinaryWriter, T>,
        decoder: Return<BinaryReader, T>
    ): PacketCodec<T> {
        return new PacketCodecImpl(encoder, decoder);
    }

    public static uint<V>(value: V): PacketCodec<V> {
        return new PacketCodecImpl(empty, () => value);
    }

    public static uintStrict<V extends Comparable>(value: V): PacketCodec<V> {
        return new PacketCodecImpl(
            (_: BinaryWriter, object: V): void => {
                if (object.equals(value)) return;
                throw new IllegalStateError(`Can't encode "${object}", expected "${value}"`);
            },
            (): V => value
        );
    }

    /**
     * Codec that writes nothing and reconstructs an object via new T(). Requires a no-arg constructor.
     * */
    public static emptyNew<T>(decoder: Constructor<T>): PacketCodec<T> {
        return new PacketCodecImpl(empty, (): T => new decoder());
    }

    /**
     * Like emptyNew, but uses a factory function instead of new
     * */
    public static empty<T>(decoder: Supplier<T>): PacketCodec<T> {
        return new PacketCodecImpl(empty, decoder);
    }

    public static optional<T>(codec: PacketCodec<T>): PacketCodec<Optional<T>> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, optional: Optional<T>): void => {
                if (optional.isPresent()) {
                    writer.writeBoolean(true);
                    codec.encode(writer, optional.get());
                } else {
                    writer.writeBoolean(false);
                }
            },
            (reader: BinaryReader): Optional<T> => {
                return reader.readBoolean() ? Optional.of(codec.decode(reader)) : Optional.empty();
            }
        );
    }

    public static listOf<V>(elementCodec: PacketCodec<V>, maxSize: number = MAX_I32): PacketCodec<V[]> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, array: V[]): void => {
                PacketCodecs.writeCollectionSize(writer, array.length, maxSize);
                for (const v of array) {
                    elementCodec.encode(writer, v);
                }
            },
            (reader: BinaryReader): V[] => {
                const size = PacketCodecs.readCollectionSize(reader, maxSize);
                const list: V[] = new Array(size).fill(null);
                for (let i = 0; i < size; i++) {
                    list[i] = elementCodec.decode(reader);
                }
                return list;
            }
        );
    }

    public static setOf<V>(elementCodec: PacketCodec<V>, maxSize: number = MAX_I32): PacketCodec<Set<V>> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, set: Set<V>): void => {
                PacketCodecs.writeCollectionSize(writer, set.size, maxSize);
                for (const v of set) {
                    elementCodec.encode(writer, v);
                }
            },
            (reader: BinaryReader): Set<V> => {
                const size = PacketCodecs.readCollectionSize(reader, maxSize);
                const set = new Set<V>();
                for (let i = 0; i < size; i++) {
                    set.add(elementCodec.decode(reader));
                }
                return set;
            }
        );
    }

    public static mapOf<K, V, M extends Map<K, V>>(
        constructor: Constructor<M>,
        keyCodec: PacketCodec<K>,
        valueCodec: PacketCodec<V>,
        maxSize: number = 2147483647,
    ): PacketCodec<M> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, map: M): void => {
                PacketCodecs.writeCollectionSize(writer, map.size, maxSize);
                for (const [key, value] of map) {
                    keyCodec.encode(writer, key);
                    valueCodec.encode(writer, value);
                }
            },
            (reader: BinaryReader): M => {
                const size = PacketCodecs.readCollectionSize(reader, maxSize);
                const map: M = new constructor();
                for (let i = 0; i < size; i++) {
                    map.set(keyCodec.decode(reader), valueCodec.decode(reader));
                }
                return map;
            }
        );
    }

    private static readCollectionSize(reader: BinaryReader, maxSize: number): number {
        const size = reader.readVarUint();
        if (size > maxSize) {
            throw new Error(`${size} elements exceeded max size of: ${maxSize}`);
        }
        return size;
    }

    private static writeCollectionSize(writer: BinaryWriter, size: number, maxSize: number): void {
        if (size > maxSize) {
            throw new Error(`${size} elements exceeded max size of: ${maxSize}`);
        }
        writer.writeVarUint(size);
    }

    public static nbt(): PacketCodec<NbtElement> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, nbt: NbtElement): void => {
                if (nbt === NbtEnd.INSTANCE) {
                    throw new TypeError("Expected non-null compound tag");
                }
                writer.writeInt8(nbt.type());
                nbt.write(writer);
            },
            (reader: BinaryReader): NbtElement => {
                const type = reader.readInt8();
                if (type === 0) return NbtEnd.INSTANCE;
                return NbtTypes.getTypeByIndex(type).read(reader, NbtAccounter.defaultQuota());
            }
        );
    }

    public static registryCodec<T>(codec: Codec<T>): PacketCodec<T> {
        const packetCodec = this.nbt();
        return new PacketCodecImpl(
            (writer: BinaryWriter, object: T): void => {
                const nbt = codec.encode(object).unwrap();
                packetCodec.encode(writer, nbt);
            },
            (reader: BinaryReader): T => {
                const nbt = packetCodec.decode(reader);
                const obj = codec.decode(nbt).getOrNull();
                if (obj === null) {
                    throw new Error(`Failed to decode: ${nbt}`);
                }
                return obj;
            }
        );
    }

    /**
     * Codec for RegistryEntry<T>, serialized by numeric ID.
     * */
    public static registryEntry<T>(registry: Registry<T>): PacketCodec<RegistryEntry<T>> {
        return this.registry(registry, r => r.getIndexedEntries());
    }

    /**
     * Codec for raw registry values (T), serialized by numeric ID.
     * */
    public static registryValue<T>(registry: Registry<T>): PacketCodec<T> {
        return this.registry(registry, r => r);
    }

    public static registry<T, R>(
        registry: Registry<T>,
        registryTransformer: Return<Registry<T>, IndexedIterable<R>>
    ): PacketCodec<R> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, object: R): void => {
                const iterable = registryTransformer(registry);
                const id = iterable.getIndex(object);
                if (id === -1) throw new Error('Object not registered', {cause: object});
                writer.writeVarUint(id);
            },
            (reader: BinaryReader): R => {
                const i = reader.readVarUint();
                const iterable = registryTransformer(registry);
                const value = iterable.getByIndex(i);
                if (value === null) throw new Error(`No entry at index ${i}`);
                return value;
            }
        );
    }

    /**
     * Projects type C to T1 for encoding,
     * then reconstructs C on decode. Ideal for single-field extraction.
     * */
    public static adapt<C, T1>(codec: PacketCodec<T1>, from: Return<C, T1>, to: Return<T1, C>): PacketCodec<C> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, value: C): void => {
                codec.encode(writer, from(value));
            },
            (reader: BinaryReader): C => {
                return to(codec.decode(reader));
            }
        );
    }

    public static adapt2<C, T1, T2>(
        codec1: PacketCodec<T1>, from1: Return<C, T1>,
        codec2: PacketCodec<T2>, from2: Return<C, T2>,
        to: (v1: T1, v2: T2) => C): PacketCodec<C> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, value: C): void => {
                codec1.encode(writer, from1(value));
                codec2.encode(writer, from2(value));
            },
            (reader: BinaryReader): C => {
                return to(
                    codec1.decode(reader),
                    codec2.decode(reader),
                );
            }
        );
    }

    /**
     * Use sparingly. Prefer "of".
     *
     * @see {@link PacketCodecs.of()}
     * */
    public static adapt3<C, T1, T2, T3>(
        codec1: PacketCodec<T1>, from1: Return<C, T1>,
        codec2: PacketCodec<T2>, from2: Return<C, T2>,
        codec3: PacketCodec<T3>, from3: Return<C, T3>,
        to: (v1: T1, v2: T2, v3: T3) => C): PacketCodec<C> {
        return new PacketCodecImpl(
            (writer: BinaryWriter, value: C): void => {
                codec1.encode(writer, from1(value));
                codec2.encode(writer, from2(value));
                codec3.encode(writer, from3(value));
            },
            (reader: BinaryReader): C => {
                return to(
                    codec1.decode(reader),
                    codec2.decode(reader),
                    codec3.decode(reader),
                );
            }
        );
    }

    /**
     * @danger Creates a codec by reflecting on public field names.
     *
     * ONLY use for plain data classes with:
     *  - Public, writable, non-method fields
     *  - Stable field names (no renaming in production)
     *
     *  Type safety is NOT guaranteed. Field order = wire order.
     *
     *  **Recommended only for**: simple DTOs, internal tools, or development prototyping.
     *
     *  @see {@link PacketCodecs.of()}
     *  @see {@link PacketCodecs.adapt()}
     * */
    public static reflection<T extends Object>(
        constructor: Constructor<T>,
        fieldCodecs: { [K in keyof T]?: PacketCodec<T[K]> }
    ): PacketCodec<T> {
        const entries = Object.entries(fieldCodecs) as [keyof T, PacketCodec<any>][];
        if (entries.length === 0) {
            throw new Error('Reflection fieldCodecs cannot be empty');
        }

        return new PacketCodecImpl(
            (writer: BinaryWriter, object: T): void => {
                for (const [key, codec] of entries) {
                    const value = object[key];
                    codec.encode(writer, value);
                }
            },
            (reader: BinaryReader): T => {
                const instance = new constructor();
                for (const [key, codec] of entries) {
                    instance[key] = codec.decode(reader);
                }
                return instance;
            }
        );
    }
}

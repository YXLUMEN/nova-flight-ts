import type {PacketCodec} from "../../network/codec/PacketCodec.ts";
import type {TrackedDataHandler} from "./TrackedDataHandler.ts";
import {PacketCodecs} from "../../network/codec/PacketCodecs.ts";
import {TrackedData} from "./TrackedData.ts";
import {StatusEffect} from "../effect/StatusEffect.ts";

export class TrackedDataHandlerRegistry {
    private static readonly DATA_HANDLERS_ID = new Map<TrackedDataHandler<any>, number>();
    private static readonly DATA_ID_HANDLERS: TrackedDataHandler<any>[] = [];

    public static readonly BOOL = this.create(PacketCodecs.BOOL);
    public static readonly INT8 = this.create(PacketCodecs.INT8);
    public static readonly VAR_UINT = this.create(PacketCodecs.VAR_UINT);
    public static readonly FLOAT = this.create(PacketCodecs.FLOAT);
    public static readonly DOUBLE = this.create(PacketCodecs.DOUBLE);
    public static readonly STATUE_EFFECTS = this.create(
        PacketCodecs.listOf(StatusEffect.ENTRY_PACKET_CODEC)
    );

    private static create<T>(codec: PacketCodec<T>): TrackedDataHandler<T> {
        const handler: TrackedDataHandler<T> = new class implements TrackedDataHandler<T> {
            public codec(): PacketCodec<T> {
                return codec;
            }

            public createData(id: number): TrackedData<T> {
                return new TrackedData(id, this);
            }

            public copy(data: T): T {
                return data;
            }
        }

        const index = this.DATA_ID_HANDLERS.length;
        this.DATA_ID_HANDLERS[index] = handler;
        this.DATA_HANDLERS_ID.set(handler, index);
        return handler;
    }

    public static getId(handler: TrackedDataHandler<any>): number | null {
        return this.DATA_HANDLERS_ID.get(handler) ?? null;
    }

    public static getHandler(id: number): TrackedDataHandler<any> | null {
        return this.DATA_ID_HANDLERS[id] ?? null;
    }
}
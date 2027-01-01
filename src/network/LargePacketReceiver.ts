import type {LargePacket} from "./packet/common/LargePacket.ts";
import {Result} from "../utils/Result.ts";
import {BinaryWriter} from "../serialization/BinaryWriter.ts";
import {Log} from "../utils/Log.ts";

// TODO WIP, don't use it
export class LargePacketReceiver {
    private readonly maxSize: number;
    private readonly pending: Map<number, PendingPacket> = new Map();

    public constructor(maxSize: number) {
        this.maxSize = maxSize;
    }

    public onLargePacket(packet: LargePacket) {
        if (packet.part || packet.end) {
            const pending = this.pending.get(packet.id);
            if (!pending) throw new Error();

            switch (pending.recv(packet)) {
                case RecvResult.OK:
                    break;
                case RecvResult.ALREADY_SETTLE:
                    this.pending.delete(packet.id);
                    break;
                case RecvResult.OVER_BUDGET:
                    this.pending.delete(packet.id);
                    break;
                case RecvResult.SETTLED:
                    this.assemble(pending);
            }
            return;
        }

        if (packet.total > this.maxSize) throw new Error();
        if (this.pending.has(packet.id)) throw new Error();

        const pending = new PendingPacket(packet.total);
        this.pending.set(packet.id, pending);
    }

    private assemble(_pending: PendingPacket) {

    }
}

class PendingPacket {
    public readonly packets: LargePacket[];
    public readonly total: number;

    private received: number = 0;
    private settled: boolean = false;

    public constructor(total: number) {
        this.total = total
        this.packets = [];
    }

    public recv(packet: LargePacket): RecvResult {
        if (this.settled) return RecvResult.ALREADY_SETTLE;

        if (packet.part) {
            this.received += packet.buffer.length;
            if (this.received > this.total) return RecvResult.OVER_BUDGET;
            this.packets.push(packet);
        }
        if (packet.end) {
            this.settled = true;
            return RecvResult.SETTLED;
        }
        return RecvResult.OK;
    }

    public assemble(): Result<Uint8Array<ArrayBuffer>, AssembleErr> {
        if (!this.settled) return Result.err(AssembleErr.STILL_PENDING);

        const packets = this.packets;
        packets.sort((a, b) => a.seq - b.seq);

        const isValidate = this.validate(packets);
        if (isValidate.isErr()) return isValidate;

        const writer = new BinaryWriter(this.total, this.total * 2);
        try {
            for (const packet of packets) writer.pushBytes(packet.buffer);
        } catch (err) {
            Log.error(err);
            return Result.err(AssembleErr.INTERNAL);
        }

        return Result.ok(writer.toUint8Array());
    }

    private validate(packets: LargePacket[]): Result<void, AssembleErr> {
        const len = packets.length;
        if (len === 0) return Result.err(AssembleErr.EMPTY_QUEUE);

        const total = this.total;
        const first = packets[0].buffer.length;
        if (first > total) return Result.err(AssembleErr.OVER_BUDGET);

        if (len === 1) {
            return first === total ? Result.ok(undefined) : Result.err(AssembleErr.UNMATCH_TOTAL_SIZE);
        }

        let size = first;
        for (let i = 1; i < len; i++) {
            const curr = packets[i];
            size += curr.buffer.length;
            if (size > total) return Result.err(AssembleErr.OVER_BUDGET);

            if (curr.seq !== packets[i - 1].seq + 1) {
                return Result.err(AssembleErr.UNCONSECUTIVE);
            }
        }

        return size === total ? Result.ok(undefined) : Result.err(AssembleErr.UNMATCH_TOTAL_SIZE);
    }
}

const enum RecvResult {
    OK,
    OVER_BUDGET,
    ALREADY_SETTLE,
    SETTLED,
}

const enum AssembleErr {
    STILL_PENDING,
    EMPTY_QUEUE,
    UNCONSECUTIVE,
    OVER_BUDGET,
    UNMATCH_TOTAL_SIZE,
    INTERNAL,
}

const enum FeedResultEnum {
    PENDING,
    COMPLETED,
    ERROR,
}

// @ts-ignore
type FeedResult =
    | { kind: FeedResultEnum.PENDING }
    | { kind: FeedResultEnum.COMPLETED; id: number; data: Uint8Array }
    | { kind: FeedResultEnum.ERROR; id: number; reason: string };
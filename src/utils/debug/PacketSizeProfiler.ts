import type {PayloadType} from "../../network/PayloadType.ts";

/**
 * 网络流量/包大小的分层采样器。
 *
 * - payload：单个业务包的实际编码字节数（不含批次容器）。
 * - batch：批次原始字节、压缩后字节、压缩标记和逻辑包数量。
 * - frame：提交给 WebSocket 或从 WebSocket 收到的完整应用帧字节数。
 *
 * 三层的统计范围互相包含，不能相加。统计总量和次数是会话内精确值；
 * 分位数只基于最近 maxSamples 条样本，避免长期采集导致内存无限增长。
 */
export class PacketSizeProfiler {
    public static readonly INSTANCE = new PacketSizeProfiler();

    private readonly maxSamples: number;
    private readonly sampleRing: (TrafficEntry | null)[];

    private sampleHead = 0;
    private sampleCount = 0;
    private droppedSamples = 0;
    private enabled = true;
    private startedAt = 0;

    private totalCount = 0;
    private totalBytes = 0;
    private maxSize = 0;
    private maxId = '';

    private readonly buckets: Map<string, Bucket> = new Map();
    private readonly kindBins: Map<TrafficKind, number[]> = new Map();
    private readonly globalBins: number[] = emptyBins();

    public constructor(maxSamples: number = DEFAULT_SAMPLE_LIMIT) {
        if (!Number.isSafeInteger(maxSamples) || maxSamples < 0) {
            throw new RangeError(`maxSamples must be a non-negative safe integer, got ${maxSamples}`);
        }
        this.maxSamples = maxSamples;
        this.sampleRing = new Array(maxSamples).fill(null);
        this.reset();
    }

    public setEnabled(enabled: boolean): void {
        this.enabled = enabled;
    }

    public isEnabled(): boolean {
        return this.enabled;
    }

    /**
     * 兼容旧接口。新增调用建议使用 recordPayload/recordBatch/recordFrame，
     * 这样数据才能被正确分层和归因。
     */
    public record(size: number, id: string = '', meta: TrafficMeta = {}): void {
        if (!this.enabled) return;
        if (!Number.isFinite(size) || size < 0) return;

        const kind = meta.kind ?? 'generic';
        const timestamp = performance.now();
        const entry: TrafficEntry = {
            size,
            id,
            kind,
            timestamp,
            ...(meta.direction !== undefined ? {direction: meta.direction} : {}),
            ...(meta.side !== undefined ? {side: meta.side} : {}),
            ...(meta.frameType !== undefined ? {frameType: meta.frameType} : {}),
            ...(meta.compressed !== undefined ? {compressed: meta.compressed} : {}),
            ...(meta.rawSize !== undefined ? {rawSize: meta.rawSize} : {}),
            ...(meta.payloadCount !== undefined ? {payloadCount: meta.payloadCount} : {}),
        };

        this.totalCount++;
        this.totalBytes += size;
        if (size > this.maxSize) {
            this.maxSize = size;
            this.maxId = id;
        }

        this.globalBins[binIndex(size)]++;
        const kindBin = this.kindBins.get(kind) ?? emptyBins();
        kindBin[binIndex(size)]++;
        this.kindBins.set(kind, kindBin);

        const key = bucketKey({...meta, id, kind});
        let bucket = this.buckets.get(key);
        if (bucket === undefined) {
            bucket = {
                id,
                kind,
                side: meta.side,
                direction: meta.direction,
                frameType: meta.frameType,
                count: 0,
                totalBytes: 0,
                min: size,
                max: size,
                rawBytes: 0,
                payloadCount: 0,
                compressedCount: 0,
                compressionKnownCount: 0,
                hasRaw: false,
                hasPayloadCount: false,
            };
            this.buckets.set(key, bucket);
        }
        bucket.count++;
        bucket.totalBytes += size;
        bucket.min = Math.min(bucket.min, size);
        bucket.max = Math.max(bucket.max, size);

        if (meta.rawSize !== undefined && Number.isFinite(meta.rawSize) && meta.rawSize >= 0) {
            bucket.rawBytes += meta.rawSize;
            bucket.hasRaw = true;
        }
        if (meta.payloadCount !== undefined && Number.isFinite(meta.payloadCount) && meta.payloadCount >= 0) {
            bucket.payloadCount += meta.payloadCount;
            bucket.hasPayloadCount = true;
        }
        if (meta.compressed !== undefined) {
            bucket.compressionKnownCount++;
            if (meta.compressed) bucket.compressedCount++;
        }

        this.retain(entry);
    }

    /** 记录一个实际编码后的逻辑 payload；批次容器由 recordBatch 单独统计。 */
    public recordPayload(
        type: PayloadType<any>,
        size: number,
        side: string,
        direction: TrafficDirection,
    ): void {
        const id = type.id.toString();
        if (ENVELOPE_PAYLOAD_IDS.has(id)) return;
        this.record(size, id, {kind: 'payload', side, direction});
    }

    public recordBatch(
        side: string,
        direction: TrafficDirection,
        payloadCount: number,
        rawSize: number,
        storedSize: number,
        compressed: boolean,
    ): void {
        this.record(storedSize, 'batch', {
            kind: 'batch',
            side,
            direction,
            rawSize,
            payloadCount,
            compressed,
        });
    }

    public recordFrame(
        side: string,
        direction: TrafficDirection,
        size: number,
        frameType: string,
    ): void {
        this.record(size, 'frame', {kind: 'frame', side, direction, frameType});
    }

    public getStats(): PacketProfile | null {
        if (this.totalCount === 0) return null;

        const samples = this.getRawSizes();
        const sortedSamples = [...samples].sort((a, b) => a.size - b.size);
        const now = performance.now();
        const durationMs = Math.max(0, now - this.startedAt);
        const seconds = durationMs / 1000;

        const samplesByKind: Map<TrafficKind, TrafficEntry[]> = new Map();
        const samplesByType: Map<string, TrafficEntry[]> = new Map();
        for (const entry of samples) {
            const kindList = samplesByKind.get(entry.kind) ?? [];
            kindList.push(entry);
            samplesByKind.set(entry.kind, kindList);

            const key = bucketKey(entry);
            const typeList = samplesByType.get(key) ?? [];
            typeList.push(entry);
            samplesByType.set(key, typeList);
        }

        const byKind: Partial<Record<TrafficKind, TrafficKindStats>> = {};
        const directionsByKind: Map<TrafficKind, Record<TrafficDirection, {
            count: number;
            totalBytes: number
        }>> = new Map();
        const kindAcc: Map<TrafficKind, { count: number; totalBytes: number; max: number; maxId: string }> = new Map();

        for (const bucket of this.buckets.values()) {
            let acc = kindAcc.get(bucket.kind);
            if (acc === undefined) {
                acc = {count: 0, totalBytes: 0, max: 0, maxId: ''};
                kindAcc.set(bucket.kind, acc);
            }
            acc.count += bucket.count;
            acc.totalBytes += bucket.totalBytes;
            if (bucket.max > acc.max) {
                acc.max = bucket.max;
                acc.maxId = bucket.id;
            }

            let directions = directionsByKind.get(bucket.kind);
            if (directions === undefined) {
                directions = {in: {count: 0, totalBytes: 0}, out: {count: 0, totalBytes: 0}};
                directionsByKind.set(bucket.kind, directions);
            }
            if (bucket.direction !== undefined) {
                const direction = directions[bucket.direction];
                direction.count += bucket.count;
                direction.totalBytes += bucket.totalBytes;
            }
        }

        for (const [kind, acc] of kindAcc) {
            const kindSamples = [...(samplesByKind.get(kind) ?? [])].sort((a, b) => a.size - b.size);
            const bins = this.kindBins.get(kind) ?? emptyBins();
            const directions = directionsByKind.get(kind) ?? {
                in: {count: 0, totalBytes: 0},
                out: {count: 0, totalBytes: 0},
            };
            byKind[kind] = {
                count: acc.count,
                totalBytes: acc.totalBytes,
                average: Math.round(acc.totalBytes / acc.count),
                p50: percentile(kindSamples, 0.5),
                p90: percentile(kindSamples, 0.9),
                p95: percentile(kindSamples, 0.95),
                p99: percentile(kindSamples, 0.99),
                max: acc.count === 0 ? null : {size: acc.max, id: acc.maxId},
                distribution: distributionOf(bins),
                sampleCount: kindSamples.length,
                bytesPerSecond: seconds > 0 ? Math.round(acc.totalBytes / seconds) : 0,
                directions,
            };
        }

        const byType: TrafficTypeStats[] = [];
        for (const [key, bucket] of this.buckets) {
            const typeSamples = samplesByType.get(key) ?? [];
            const sortedTypeSamples = [...typeSamples].sort((a, b) => a.size - b.size);
            const base: TrafficTypeStats = {
                id: bucket.id,
                kind: bucket.kind,
                ...(bucket.side !== undefined ? {side: bucket.side} : {}),
                ...(bucket.direction !== undefined ? {direction: bucket.direction} : {}),
                ...(bucket.frameType !== undefined ? {frameType: bucket.frameType} : {}),
                count: bucket.count,
                totalBytes: bucket.totalBytes,
                average: Math.round(bucket.totalBytes / bucket.count),
                max: bucket.max,
                p50: numericPercentile(sortedTypeSamples, 0.5),
                p90: numericPercentile(sortedTypeSamples, 0.9),
                p95: numericPercentile(sortedTypeSamples, 0.95),
                p99: numericPercentile(sortedTypeSamples, 0.99),
                ...(bucket.hasRaw ? {rawBytes: bucket.rawBytes} : {}),
                ...(bucket.hasPayloadCount ? {payloadCount: bucket.payloadCount} : {}),
                ...(bucket.compressionKnownCount > 0
                    ? {
                        compressedCount: bucket.compressedCount,
                        compressionKnownCount: bucket.compressionKnownCount,
                    }
                    : {}),
            };
            byType.push(base);
        }
        byType.sort((a, b) => b.totalBytes - a.totalBytes || b.count - a.count);

        return {
            generatedAt: Date.now(),
            durationMs,
            bytesPerSecond: seconds > 0 ? Math.round(this.totalBytes / seconds) : 0,
            sampleLimit: this.maxSamples,
            sampleCount: samples.length,
            droppedSamples: this.droppedSamples,
            count: this.totalCount,
            totalBytes: this.totalBytes,
            average: Math.round(this.totalBytes / this.totalCount),
            p50: percentile(sortedSamples, 0.5),
            p90: percentile(sortedSamples, 0.9),
            p95: percentile(sortedSamples, 0.95),
            p99: percentile(sortedSamples, 0.99),
            max: {size: this.maxSize, id: this.maxId},
            distribution: distributionOf(this.globalBins),
            byKind,
            byType,
        };
    }

    /** 返回当前采样窗口内的样本，按记录顺序排列。 */
    public getRawSizes(): TrafficEntry[] {
        const entries: TrafficEntry[] = [];
        for (let i = 0; i < this.sampleCount; i++) {
            const entry = this.sampleRing[(this.sampleHead + i) % this.maxSamples];
            if (entry !== null) entries.push({...entry});
        }
        return entries;
    }

    public reset(): void {
        this.buckets.clear();
        this.kindBins.clear();
        this.globalBins.fill(0);
        this.sampleRing.fill(null);
        this.sampleHead = 0;
        this.sampleCount = 0;
        this.droppedSamples = 0;
        this.totalCount = 0;
        this.totalBytes = 0;
        this.maxSize = 0;
        this.maxId = '';
        this.startedAt = performance.now();
    }

    private retain(entry: TrafficEntry): void {
        if (this.maxSamples === 0) {
            this.droppedSamples++;
            return;
        }

        if (this.sampleCount < this.maxSamples) {
            this.sampleRing[(this.sampleHead + this.sampleCount) % this.maxSamples] = entry;
            this.sampleCount++;
            return;
        }

        this.sampleRing[this.sampleHead] = entry;
        this.sampleHead = (this.sampleHead + 1) % this.maxSamples;
        this.droppedSamples++;
    }

    public toJSON() {
        return this.getStats();
    }
}

export type TrafficKind = 'generic' | 'payload' | 'batch' | 'frame';
export type TrafficDirection = 'in' | 'out';

export interface TrafficMeta {
    /** 层级。默认 generic，避免和旧调用方的数据混在一起解释。 */
    kind?: TrafficKind;
    /** 相对于当前端点：in 为本端收到，out 为本端发出。 */
    direction?: TrafficDirection;
    /** 本端身份，通常为 client 或 server。 */
    side?: string;
    /** 最终网络帧的类型，例如 broadcast、single、c2s。 */
    frameType?: string;
    /** 仅 batch：压缩前的编码字节数。 */
    rawSize?: number;
    /** 仅 batch：这一批包含的逻辑包数量。 */
    payloadCount?: number;
    /** 仅 batch：是否经过压缩。 */
    compressed?: boolean;
}

export interface TrafficEntry extends TrafficMeta {
    readonly size: number;
    readonly id: string;
    readonly kind: TrafficKind;
    readonly timestamp: number;
}

export interface PacketPercentile {
    readonly size: number;
    readonly id: string;
}

export interface PacketLayerStats {
    readonly count: number;
    readonly totalBytes: number;
    readonly average: number;
    readonly p50: PacketPercentile | null;
    readonly p90: PacketPercentile | null;
    readonly p95: PacketPercentile | null;
    readonly p99: PacketPercentile | null;
    readonly max: PacketPercentile | null;
    readonly distribution: Readonly<Record<string, number>>;
    /** 实际保留在采样窗口中的样本数；分位数只基于这些样本。 */
    readonly sampleCount: number;
}

export interface TrafficTypeStats {
    readonly id: string;
    readonly kind: TrafficKind;
    readonly side?: string;
    readonly direction?: TrafficDirection;
    readonly frameType?: string;
    /** 会话内精确值，不受采样窗口影响。 */
    readonly count: number;
    readonly totalBytes: number;
    readonly average: number;
    readonly max: number;
    /** 分位数基于采样窗口，样本被淘汰后可能为 null。 */
    readonly p50: number | null;
    readonly p90: number | null;
    readonly p95: number | null;
    readonly p99: number | null;
    readonly rawBytes?: number;
    readonly payloadCount?: number;
    readonly compressedCount?: number;
    readonly compressionKnownCount?: number;
}

export interface TrafficKindStats extends PacketLayerStats {
    readonly bytesPerSecond: number;
    readonly directions: Readonly<Record<TrafficDirection, { readonly count: number; readonly totalBytes: number }>>;
}

export interface PacketProfile extends PacketLayerStats {
    readonly generatedAt: number;
    readonly durationMs: number;
    readonly bytesPerSecond: number;
    readonly sampleLimit: number;
    readonly droppedSamples: number;
    readonly byKind: Partial<Record<TrafficKind, TrafficKindStats>>;
    /** 按会话总字节数降序排列。逻辑包、批次、最终帧不可相加。 */
    readonly byType: readonly TrafficTypeStats[];
}

interface Bucket {
    readonly id: string;
    readonly kind: TrafficKind;
    readonly side: string | undefined;
    readonly direction: TrafficDirection | undefined;
    readonly frameType: string | undefined;
    count: number;
    totalBytes: number;
    min: number;
    max: number;
    rawBytes: number;
    payloadCount: number;
    compressedCount: number;
    compressionKnownCount: number;
    hasRaw: boolean;
    hasPayloadCount: boolean;
}

interface Bin {
    readonly name: string;
    readonly max: number;
}

const BINS: readonly Bin[] = [
    {name: '1-64', max: 64},
    {name: '65-256', max: 256},
    {name: '257-1024', max: 1024},
    {name: '1025-4096', max: 4096},
    {name: '>4096', max: Infinity},
];

const DEFAULT_SAMPLE_LIMIT = 8192;

/** 这些容器已经在 batch 层单独记录，不应再作为业务 payload 重复计入。 */
const ENVELOPE_PAYLOAD_IDS: ReadonlySet<string> = new Set([
    'nova-flight:batch_buffer',
    'nova-flight:integrated_batch_buffer',
]);

function emptyBins(): number[] {
    return BINS.map(() => 0);
}

function distributionOf(bins: readonly number[]): Record<string, number> {
    const result: Record<string, number> = {};
    for (let i = 0; i < BINS.length; i++) {
        result[BINS[i].name] = bins[i] ?? 0;
    }
    return result;
}

function binIndex(size: number): number {
    for (let i = 0; i < BINS.length; i++) {
        if (size <= BINS[i].max) return i;
    }
    return BINS.length - 1;
}

function percentile(sorted: readonly TrafficEntry[], fraction: number): PacketPercentile | null {
    if (sorted.length === 0) return null;
    const index = Math.min(sorted.length - 1, Math.floor(sorted.length * fraction));
    const entry = sorted[index];
    return {size: entry.size, id: entry.id};
}

function numericPercentile(sorted: readonly TrafficEntry[], fraction: number): number | null {
    return percentile(sorted, fraction)?.size ?? null;
}

function bucketKey(meta: {
    id: string;
    kind: TrafficKind;
    side?: string;
    direction?: TrafficDirection;
    frameType?: string;
}): string {
    return [meta.kind, meta.side ?? '', meta.direction ?? '', meta.id, meta.frameType ?? ''].join('\u0000');
}
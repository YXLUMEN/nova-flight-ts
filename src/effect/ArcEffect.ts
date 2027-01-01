import type {VisualEffect} from "./VisualEffect.ts";
import type {VisualEffectType} from "./VisualEffectType.ts";
import type {PacketCodec} from "../network/codec/PacketCodec.ts";
import type {ViewRect} from "../client/render/Camera.ts";
import {isRangeInView} from "../utils/render/render_util.ts";
import {lerp} from "../utils/math/math.ts";
import {isClient} from "../configs/RuntimeConfig.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {VisualEffectTypes} from "./VisualEffectTypes.ts";

export class ArcEffect implements VisualEffect {
    public static readonly PACKET_CODEC: PacketCodec<ArcEffect> = PacketCodecs.of(
        (writer, value) => {
            writer.writeFloat(value.startX);
            writer.writeFloat(value.startY);
            writer.writeFloat(value.endX);
            writer.writeFloat(value.endY);

            writer.writeVarUint(value.life);
            writer.writeFloat(value.width);
            PacketCodecs.COLOR_HEX.encode(writer, value.color);
            writer.writeVarUint(value.arcCount);
            writer.writeVarUint(value.segments);
        },
        reader => {
            return new ArcEffect(
                reader.readFloat(),
                reader.readFloat(),
                reader.readFloat(),
                reader.readFloat(),

                reader.readVarUint(),
                reader.readFloat(),
                PacketCodecs.COLOR_HEX.decode(reader),
                reader.readVarUint(),
                reader.readVarUint()
            );
        }
    );

    private readonly startX: number;
    private readonly startY: number;
    private readonly endX: number;
    private readonly endY: number;

    private readonly life: number;
    private prevAge: number = 0;
    private age: number = 0;

    private readonly arcCount: number;
    private readonly segments: number;
    private readonly color: string;
    private readonly width: number;
    private readonly blur: boolean;

    private cachedArcs: number[][] = [];

    public constructor(
        x: number, y: number, tx: number, ty: number,
        life: number = 2,
        width: number = 2,
        color: string = '#8af',
        arcCount: number = 3,
        segments: number = 30,
    ) {
        this.startX = x;
        this.startY = y;
        this.endX = tx;
        this.endY = ty;

        this.life = life || 1;
        this.width = width;
        this.color = color;
        this.arcCount = arcCount;
        this.segments = segments;
        this.blur = width > 1.5;

        if (isClient) this.rebuildArcs();
    }

    public getType(): VisualEffectType<ArcEffect> {
        return VisualEffectTypes.ARC;
    }

    public tick() {
        this.prevAge = this.age++;
    }

    public render(ctx: CanvasRenderingContext2D, tickDelta: number) {
        ctx.save();
        if (this.blur) {
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
        }

        const lerpT = lerp(tickDelta, this.prevAge, this.age);
        ctx.globalAlpha = 1.0 - (lerpT / this.life);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.width;

        ctx.beginPath();
        for (const points of this.cachedArcs) {
            ctx.moveTo(points[0], points[1]);
            for (let i = 2; i < points.length; i += 2) {
                ctx.lineTo(points[i], points[i + 1]);
            }
        }
        ctx.stroke();
        ctx.restore();
    }

    public shouldRender(view: ViewRect): boolean {
        return isRangeInView(this.startX, this.startY, 0, view) || isRangeInView(this.endX, this.endY, 0, view);
    }

    public isAlive(): boolean {
        return this.age < this.life;
    }

    public kill() {
        this.age = this.life;
    }

    private rebuildArcs(): void {
        this.cachedArcs.length = 0;
        const dx = this.endX - this.startX;
        const dy = this.endY - this.startY;
        const len = Math.hypot(dx, dy);
        if (len === 0) return;

        const perpX = -dy / len; // 垂直单位向量
        const perpY = dx / len;

        for (let arc = 0; arc < this.arcCount; arc++) {
            const points = [this.startX, this.startY];
            let currentOffset = 0;

            // 用“累积随机偏移”制造连续弯曲
            for (let i = 1; i < this.segments; i++) {
                const t = i / this.segments;

                // 锥形约束
                const envelope = t * (1 - t) * 4; // 0→1→0
                const targetOffset = (Math.random() * 2 - 1) * 30 * envelope;

                // 平滑过渡到目标偏移
                currentOffset = currentOffset * 0.7 + targetOffset * 0.3;

                const baseX = this.startX + dx * t;
                const baseY = this.startY + dy * t;

                const offsetX = perpX * currentOffset;
                const offsetY = perpY * currentOffset;

                points.push(baseX + offsetX, baseY + offsetY);
            }

            points.push(this.endX, this.endY);
            this.cachedArcs.push(points);
        }
    }
}
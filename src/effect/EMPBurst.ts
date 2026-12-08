import type {VisualEffect} from "./VisualEffect.ts";
import type {VisualEffectType} from "./VisualEffectType.ts";
import type {Vec2} from "../utils/math/Vec2.ts";
import type {PacketCodec} from "../network/codec/PacketCodec.ts";
import type {ViewRect} from "../client/render/Camera.ts";
import {isRangeInView} from "../utils/render/render.ts";
import {lerp, TAU} from "../utils/math/math.ts";
import {decodeFromInt8, encodeToInt8} from "../utils/net_util.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {VisualEffectTypes} from "./VisualEffectTypes.ts";

const BOLTS = 8;
const SEGS = 12;

export class EMPBurst implements VisualEffect {
    public static readonly PACKET_CODEC: PacketCodec<EMPBurst> = PacketCodecs.of(
        (writer, value) => {
            const flag = value.buildDeltaFlag();
            writer.writeVarUint(flag);

            PacketCodecs.VECTOR2D.encode(writer, value.pos);
            writer.writeUint16(value.radius);

            if (flag & 1 << 0) writer.writeFloat(value.life);
            if (flag & 1 << 1) PacketCodecs.COLOR_HEX.encode(writer, value.color);
            if (flag & 1 << 2) writer.writeInt8(value.thickness);
            if (flag & 1 << 3) writer.writeInt8(encodeToInt8(value.jitter, 1));
        },
        reader => {
            const flag = reader.readVarUint();

            return new EMPBurst(
                PacketCodecs.VECTOR2D.decode(reader),
                reader.readUint16(),
                (flag & 1 << 0) ? reader.readFloat() : undefined,
                (flag & 1 << 1) ? PacketCodecs.COLOR_HEX.decode(reader) : undefined,
                (flag & 1 << 2) ? reader.readUint8() : undefined,
                (flag & 1 << 3) ? decodeFromInt8(reader.readUint8(), 1) : undefined,
            );
        }
    );

    private prevAge = 0;
    private age = 0;

    private readonly pos: Vec2;
    private readonly radius: number;
    private readonly life: number;
    private readonly color: string;
    private readonly thickness: number;
    private readonly jitter: number;

    public constructor(
        pos: Vec2,
        radius: number,
        life = 12,
        color = '#66ccff',
        thickness = 2,
        jitter = 0.9,
    ) {
        this.jitter = jitter;
        this.thickness = thickness;
        this.color = color;
        this.life = life || 1;
        this.radius = radius;
        this.pos = pos;
    }

    public getType(): VisualEffectType<EMPBurst> {
        return VisualEffectTypes.EMP_BURST;
    }

    public tick(): void {
        this.prevAge = this.age++;
    }

    public render(ctx: CanvasRenderingContext2D, tickDelta: number): void {
        const lerpT = lerp(tickDelta, this.prevAge, this.age);
        const p = lerpT / this.life;
        const easeOut = 1 - (1 - p) * (1 - p);
        const rNow = this.radius * easeOut;
        const alpha = 1 - p;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.strokeStyle = this.color;

        // 冲击环
        ctx.globalAlpha = alpha * 0.6;
        ctx.lineWidth = 6 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, rNow, 0, TAU);
        ctx.stroke();

        // 电弧
        ctx.globalAlpha = alpha;
        ctx.lineWidth = this.thickness;
        ctx.beginPath();
        for (let b = 0; b < BOLTS; b++) {
            const a = (b / BOLTS) * TAU + (Math.random() - 0.5) * 0.3;

            ctx.moveTo(this.pos.x, this.pos.y);
            for (let s = 1; s <= SEGS; s++) {
                const tSeg = s / SEGS;
                const r = rNow * tSeg;
                const off = (Math.random() - 0.5) * this.jitter * (this.radius * 0.1) * (1 - p);
                const nx = Math.cos(a), ny = Math.sin(a);
                const px = -ny, py = nx;
                const x = this.pos.x + nx * r + px * off;
                const y = this.pos.y + ny * r + py * off;
                ctx.lineTo(x, y);
            }
        }

        ctx.stroke();
        ctx.restore();
    }

    public shouldRender(view: ViewRect): boolean {
        const radius = this.radius + 6;
        return isRangeInView(this.pos.x, this.pos.y, radius, view);
    }

    public isAlive(): boolean {
        return this.age < this.life;
    }

    public kill() {
        this.age = this.life;
    }

    public buildDeltaFlag(): number {
        let flag = 0;
        if (this.life !== 0.6) flag |= 1 << 0;
        if (this.color !== '#66ccff') flag |= 1 << 1;
        if (this.thickness !== 2) flag |= 1 << 2;
        if (this.jitter !== 0.9) flag |= 1 << 3;
        return flag;
    }
}

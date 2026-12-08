import type {VisualEffect} from "./VisualEffect.ts";
import type {VisualEffectType} from "./VisualEffectType.ts";
import type {Vec2} from "../utils/math/Vec2.ts";
import type {PacketCodec} from "../network/codec/PacketCodec.ts";
import type {ViewRect} from "../client/render/Camera.ts";
import type {SpriteCtx} from "../client/render/cache/LRURenderCache.ts";
import {clamp, easeOutCubic, easeOutQuad, lerp, mulberry32, noise1, smoothstep, TAU} from "../utils/math/math.ts";
import {isRangeInView} from "../utils/render/render.ts";
import {buildSprite} from "../client/render/cache/RenderCache.ts";
import {isClient, isServer} from "../configs/RuntimeConfig.ts";
import {appEvent} from "../event/EventBus.ts";
import {PacketCodecs} from "../network/codec/PacketCodecs.ts";
import {VisualEffectTypes} from "./VisualEffectTypes.ts";
import {AABB} from "../utils/math/AABB.ts";
import {MemoryLRU} from "../utils/collection/MemoryLRU.ts";

const LIFE = 17;
const WAVE_START = 0.04;
const WAVE_DUR = 0.44;
const MAX_TARGETS = 8;

const COLOR_DEEP = '#2b6bff';
const COLOR_MID = '#6fd8ff';
const COLOR_CORE = '#f2feff';
const COLOR_SPARK = '#d8f7ff';

export class FancyEmpBurst implements VisualEffect {
    public static readonly PACKET_CODEC: PacketCodec<FancyEmpBurst> = PacketCodecs.of(
        (writer, value) => {
            PacketCodecs.VECTOR2D.encode(writer, value.pos);
            writer.writeUint16(value.radius);
            writer.writeUint32(value.seed);
            writer.writeVarUint(value.targets.length);
            for (const target of value.targets) {
                const angle = ((target.angle % TAU) + TAU) % TAU;
                writer.writeInt8(Math.round(angle / TAU * 255) & 0xFF);
                writer.writeUint16(Math.min(0xFFFF, Math.round(target.dist)));
            }
        },
        reader => {
            const pos = PacketCodecs.VECTOR2D.decode(reader);
            const radius = reader.readUint16();
            const seed = reader.readUint32();
            const count = reader.readVarUint();
            const targets: EMPBurstTarget[] = [];

            for (let i = 0; i < count; i++) {
                const angle = reader.readUint8() / 255 * TAU;
                const dist = reader.readUint16();
                if (i < MAX_TARGETS) targets.push({angle, dist});
            }

            return new FancyEmpBurst(pos, radius, seed, targets);
        }
    );

    private static BAKE_CACHE: MemoryLRU<BakeLayer, ImageBitmap>;

    public readonly pos: Vec2;
    public readonly radius: number;
    public readonly seed: number;
    public readonly targets: readonly EMPBurstTarget[];

    private readonly segCount: number;
    private readonly bolts: Bolt[] = null!;
    private readonly crawlers: Crawler[] = null!;
    private readonly ions: Ion[] = null!;
    private readonly streaks: Streak[] = null!;
    private readonly residuals: Residual[] = null!;

    private readonly coreSeed: number = 0;
    private prevAge = 0;
    private age = 0;

    public constructor(
        pos: Vec2,
        radius: number,
        seed: number = FancyEmpBurst.randomSeed(),
        targets: readonly EMPBurstTarget[] = [],
    ) {
        this.pos = pos;
        this.radius = clamp(Math.round(radius), 1, 0xFFFF);
        this.seed = seed >>> 0;
        this.targets = targets.slice(0, MAX_TARGETS);
        this.segCount = Math.max(10, Math.min(22, Math.round(this.radius / 12)));

        if (isServer) return;
        this.bolts = [];
        this.crawlers = [];
        this.ions = [];
        this.streaks = [];
        this.residuals = [];

        const rnd = mulberry32(this.seed);
        this.coreSeed = rnd() * 100;

        const boltCount = this.radius < 140 ? 8 : this.radius < 320 ? 10 : 12;
        const maxBranches = this.radius > 700 ? 1 : 2;

        for (let i = 0; i < boltCount; i++) {
            const branchCount = maxBranches === 1 ? 1 : 1 + (rnd() < 0.6 ? 1 : 0);
            const branches: BoltBranch[] = [];

            for (let k = 0; k < branchCount; k++) {
                branches.push({
                    at: 0.45 + rnd() * 0.30,
                    spread: (rnd() < 0.5 ? -1 : 1) * (0.28 + rnd() * 0.45),
                    len: 0.28 + rnd() * 0.30,
                    seed: rnd() * 1000,
                });
            }

            this.bolts.push({
                angle: (i / boltCount) * TAU + (rnd() - 0.5) * 0.55,
                delay: 0.015 + rnd() * 0.085,
                travel: 0.10 + rnd() * 0.08,
                life: 0.34 + rnd() * 0.22,
                jitter: 0.65 + rnd() * 0.9,
                width: 0.7 + rnd() * 0.55,
                seed: rnd() * 1000,
                curve: (rnd() < 0.5 ? -1 : 1) * (0.3 + rnd() * 0.9),
                branches,
                pts: [],
            });
        }

        const crawlerCount = this.radius < 80 ? 5 : 9;
        for (let i = 0; i < crawlerCount; i++) {
            this.crawlers.push({
                a: rnd() * TAU,
                span: 0.14 + rnd() * 0.22,
                speed: 0.35 + rnd() * 0.8,
                seed: rnd() * 1000,
            });
        }

        const ionCount = this.radius > 700 ? 20 : 40;
        for (let i = 0; i < ionCount; i++) {
            this.ions.push({
                a: rnd() * TAU,
                v: 0.35 + rnd() * 0.85,
                size: 0.9 + rnd() * 1.9,
                delay: 0.03 + rnd() * 0.14,
                life: 0.30 + rnd() * 0.45,
                seed: rnd() * 1000,
                dir: rnd() < 0.5 ? -1 : 1,
            });
        }

        for (let i = 0; i < 16; i++) {
            this.streaks.push({
                a: rnd() * TAU,
                delay: 0.04 + rnd() * 0.16,
                life: 0.16 + rnd() * 0.20,
                speed: 1.6 + rnd() * 3.4,
                len: 0.05 + rnd() * 0.09,
                width: 1 + rnd() * 1.2,
            });
        }

        const residualCount = this.radius < 80 ? 3 : 7;
        for (let i = 0; i < residualCount; i++) {
            this.residuals.push({
                a: rnd() * TAU,
                len: 0.30 + rnd() * 0.55,
                seed: rnd() * 1000,
                delay: 0.40 + rnd() * 0.28,
                life: 0.07 + rnd() * 0.09,
            });
        }
    }

    public getType(): VisualEffectType<FancyEmpBurst> {
        return VisualEffectTypes.FANCY_EMP_BURST;
    }

    public tick(): void {
        this.prevAge = this.age++;
    }

    public render(ctx: CanvasRenderingContext2D, tickDelta: number): void {
        const age = lerp(tickDelta, this.prevAge, this.age);
        if (age < 0 || age > LIFE) return;
        const t = age / LIFE;

        const R = this.radius;
        const waveP = clamp((t - WAVE_START) / WAVE_DUR, 0, 1);
        const ringR = R * (0.02 + 0.98 * easeOutCubic(waveP));
        const waveFade = 1 - smoothstep(0.45, 1, waveP);
        const endFade = 1 - smoothstep(0.80, 1.0, t / LIFE);
        const charge = smoothstep(0.0, 0.09, t);
        const blast = smoothstep(0.04, 0.082, t) * Math.exp(-Math.max(0, t - 0.082) * 7.5);
        const fade = waveFade * endFade;
        const slot = Math.floor(t * 26);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.translate(this.pos.x, this.pos.y);
        ctx.setLineDash([]);

        this.renderCore(ctx, R, ringR, charge, blast, fade, endFade);
        this.renderWave(ctx, R, ringR, waveP, fade, t);
        this.renderBolts(ctx, R, ringR, waveP, t, slot);

        if (ringR > 1 && waveP > 0.08) this.renderCrawlers(ctx, R, ringR, waveFade, t, slot);

        this.renderBlastLines(ctx, R, t);
        this.renderParticles(ctx, R, t);
        this.renderAfterglow(ctx, R, t);
        this.renderTargets(ctx, R, ringR, t);

        ctx.restore();
    }

    public shouldRender(view: ViewRect): boolean {
        return isRangeInView(this.pos.x, this.pos.y, this.radius * 1.25 + 32, view);
    }

    public isAlive(): boolean {
        return this.age < LIFE;
    }

    public kill(): void {
        this.age = LIFE;
    }

    private renderCore(
        ctx: CanvasRenderingContext2D,
        R: number,
        ringR: number,
        charge: number,
        blast: number,
        fade: number,
        endFade: number,
    ): void {
        const haloR = Math.max(R * 0.10, ringR * 0.92);
        ctx.globalAlpha = clamp(0.08 + 0.20 * blast, 0, 1) * (0.05 + 0.95 * fade);
        this.drawSprite(ctx, BakeLayer.GLOW, haloR * 2.3);

        const coreR = R * (0.03 + 0.15 * blast + 0.02 * charge);
        ctx.globalAlpha = clamp(0.15 + 0.60 * blast + 0.25 * charge, 0, 1) * endFade;
        this.drawSprite(ctx, BakeLayer.HOT, coreR * 4.6);
        ctx.globalAlpha = clamp(0.45 + 0.40 * blast, 0, 1) * endFade;
        this.drawSprite(ctx, BakeLayer.HOT, coreR * 1.8);
    }

    private renderWave(
        ctx: CanvasRenderingContext2D,
        R: number,
        ringR: number,
        waveP: number,
        fade: number,
        t: number,
    ): void {
        if (ringR <= 1 || fade <= 0.001) return;

        ctx.globalAlpha = 1;
        this.strokeRing(ctx, ringR, 18 * (1 - waveP * 0.55) + 3, COLOR_DEEP, 0.09 * fade);
        this.strokeRing(ctx, ringR, 7 * (1 - waveP * 0.5) + 1.5, COLOR_MID, 0.28 * fade);
        this.strokeRing(ctx, ringR, Math.max(1.2, R * 0.0045), COLOR_CORE, 0.45 * fade);

        // 断续电痕：让前缘有缺口，避免看起来像画出来的圆
        ctx.setLineDash([16, 7, 3, 6, 11, 5]);
        ctx.lineDashOffset = -t * 180;
        this.strokeRing(ctx, ringR * 1.002, Math.max(1.3, R * 0.006), COLOR_CORE, 0.85 * fade);
        ctx.setLineDash([]);
    }

    private renderBolts(
        ctx: CanvasRenderingContext2D,
        R: number,
        ringR: number,
        waveP: number,
        t: number,
        slot: number,
    ): void {
        const w0 = 2.0 + R * 0.010;

        for (const b of this.bolts) {
            const local = t - b.delay;
            if (local < 0 || local > b.life) continue;

            const lf = clamp(local / b.life, 0, 1);
            const alpha = smoothstep(0, 0.035, local)
                * (1 - smoothstep(0.55, 1, lf))
                * (0.85 + 0.15 * Math.sin(t * 43 + b.seed));
            if (alpha <= 0.01) continue;

            const reach = clamp(local / b.travel, 0, 1);
            const len = ringR * easeOutQuad(reach);
            if (len < 1) continue;

            this.buildBolt(b, len, slot, waveP);
            const pts = b.pts;
            const bw = w0 * b.width;

            ctx.beginPath();
            ctx.moveTo(pts[0], pts[1]);
            for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);

            ctx.strokeStyle = COLOR_DEEP;
            ctx.lineWidth = bw * 2.8;
            ctx.globalAlpha = alpha * 0.16;
            ctx.stroke();

            ctx.strokeStyle = COLOR_MID;
            ctx.lineWidth = bw * 0.95;
            ctx.globalAlpha = alpha * 0.52;
            ctx.stroke();

            ctx.strokeStyle = COLOR_CORE;
            ctx.lineWidth = Math.max(1, bw * 0.30);
            ctx.globalAlpha = alpha * 0.95;
            ctx.stroke();

            for (const br of b.branches) {
                if (reach < br.at + 0.04) continue;

                const bi = Math.floor(br.at * this.segCount) * 2;
                if (bi + 1 >= pts.length) continue;

                const sx = pts[bi], sy = pts[bi + 1];
                const ba = b.angle + br.spread;
                const blen = len * (1 - br.at) * br.len;
                if (blen < 2) continue;

                const bnx = Math.cos(ba), bny = Math.sin(ba);
                const bpx = -bny, bpy = bnx;
                const bj = R * 0.035;

                ctx.beginPath();
                ctx.moveTo(sx, sy);
                for (let s = 1; s <= 5; s++) {
                    const sf = s / 5;
                    const env = Math.sin(Math.PI * sf);
                    const off = env * bj * (
                        noise1(sf * 4.7 + br.seed + slot * 2.1)
                        + 0.4 * noise1(sf * 9.1 + br.seed * 1.7)
                    );
                    ctx.lineTo(
                        sx + bnx * blen * sf + bpx * off,
                        sy + bny * blen * sf + bpy * off,
                    );
                }

                ctx.strokeStyle = COLOR_MID;
                ctx.lineWidth = bw * 0.55;
                ctx.globalAlpha = alpha * 0.30;
                ctx.stroke();

                ctx.strokeStyle = COLOR_CORE;
                ctx.lineWidth = Math.max(1, bw * 0.20);
                ctx.globalAlpha = alpha * 0.72;
                ctx.stroke();
            }

            ctx.globalAlpha = alpha * (1 - reach * 0.35) * 0.9;
            this.drawSpriteAt(ctx, BakeLayer.DOT, pts[pts.length - 2], pts[pts.length - 1], bw * 4.2);
        }
    }

    private renderCrawlers(
        ctx: CanvasRenderingContext2D,
        R: number,
        ringR: number,
        waveFade: number,
        t: number,
        slot: number,
    ): void {
        const cw = Math.max(1.1, R * 0.005);

        ctx.beginPath();
        for (const c of this.crawlers) {
            const base = c.a + t * c.speed;
            const span = c.span * (0.7 + 0.3 * waveFade);
            if (span < 0.02) continue;

            for (let s = 0; s <= 6; s++) {
                const sf = s / 6;
                const ang = base + (sf - 0.5) * span;
                const off = 1 + 0.012 * noise1(sf * 5.1 + c.seed + slot * 2.7);
                const x = Math.cos(ang) * ringR * off;
                const y = Math.sin(ang) * ringR * off;
                s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }
        }

        ctx.strokeStyle = COLOR_DEEP;
        ctx.lineWidth = cw * 4.5;
        ctx.globalAlpha = 0.10 * waveFade;
        ctx.stroke();

        ctx.strokeStyle = COLOR_CORE;
        ctx.lineWidth = cw * 1.15;
        ctx.globalAlpha = 0.78 * waveFade;
        ctx.stroke();
    }

    private renderBlastLines(ctx: CanvasRenderingContext2D, R: number, t: number): void {
        if (t > 0.15 || t < 0.055) return;

        ctx.strokeStyle = COLOR_SPARK;
        ctx.lineWidth = 1.1;
        ctx.globalAlpha = (1 - smoothstep(0.055, 0.15, t)) * 0.10;
        ctx.beginPath();

        for (let i = 0; i < 14; i++) {
            const ang = (i / 14) * TAU + 0.17;
            const r0 = R * (0.40 + 0.15 * Math.abs(noise1(i * 7.1 + t * 40)));
            const r1 = R * (1.05 + 0.35 * Math.abs(noise1(i * 3.7 + 9.1)));
            ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
            ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        }

        ctx.stroke();
    }

    private renderParticles(ctx: CanvasRenderingContext2D, R: number, t: number): void {
        for (const s of this.streaks) {
            const local = t - s.delay;
            if (local < 0 || local > s.life) continue;

            const p = local / s.life;
            const r0 = R * (0.10 + s.speed * local);
            const r1 = r0 + R * s.len * (1 - p * 0.5);
            if (r0 > R * 1.25) continue;

            const dx = Math.cos(s.a), dy = Math.sin(s.a);
            ctx.globalAlpha = (1 - p) * 0.55;
            ctx.strokeStyle = COLOR_SPARK;
            ctx.lineWidth = s.width;
            ctx.beginPath();
            ctx.moveTo(dx * r0, dy * r0);
            ctx.lineTo(dx * r1, dy * r1);
            ctx.stroke();
        }
    }

    private renderAfterglow(ctx: CanvasRenderingContext2D, R: number, t: number): void {
        if (t <= 0.40) return;

        const u = clamp((t - 0.40) / (LIFE - 0.40), 0, 1);
        const a = (1 - u) * (1 - u);

        // 残余放电：从中心重新打向不同方向的小电弧
        for (const r of this.residuals) {
            const local = t - r.delay;
            if (local < 0 || local > r.life) continue;

            const f = Math.sin(Math.PI * local / r.life) * a;
            if (f <= 0.01) continue;

            const len = R * r.len;
            const slotR = Math.floor(t * 16);
            ctx.beginPath();

            for (let s = 0; s <= 5; s++) {
                const sf = s / 5;
                const env = Math.sin(Math.PI * sf);
                const off = env * R * 0.03 * noise1(sf * 4.1 + r.seed + slotR * 2.3);
                const rr = len * sf;
                const x = Math.cos(r.a) * rr - Math.sin(r.a) * off;
                const y = Math.sin(r.a) * rr + Math.cos(r.a) * off;
                s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            }

            ctx.strokeStyle = COLOR_MID;
            ctx.lineWidth = 2.2;
            ctx.globalAlpha = 0.16 * f;
            ctx.stroke();

            ctx.strokeStyle = COLOR_CORE;
            ctx.lineWidth = 0.9;
            ctx.globalAlpha = 0.55 * f;
            ctx.stroke();
        }

        const rem = (1 - smoothstep(0.45, LIFE, t)) * (0.4 + 0.6 * Math.abs(Math.sin(t * 46)));
        ctx.globalAlpha = 0.35 * rem;
        this.drawSprite(ctx, BakeLayer.HOT, R * 0.50);
    }

    private renderTargets(
        ctx: CanvasRenderingContext2D,
        R: number,
        ringR: number,
        t: number,
    ): void {
        if (this.targets.length === 0) return;

        for (let i = 0; i < this.targets.length; i++) {
            const target = this.targets[i];
            const dist = target.dist;
            if (dist < 1) continue;

            const reach = ringR / dist;
            if (reach < 0.50 || reach > 1.18) continue;

            const hit = timeAtRadius(R, dist);
            const flash = t >= hit ? clamp(1 - (t - hit) / 0.18, 0, 1) : 0;
            const tendril = smoothstep(0.50, 0.72, reach) * (1 - smoothstep(0.96, 1.16, reach));
            const tx = Math.cos(target.angle) * dist;
            const ty = Math.sin(target.angle) * dist;
            const startR = Math.min(dist, ringR * 0.985);
            const length = dist - startR;

            if (tendril > 0.02 && length > 2) {
                const jitter = Math.min(R * 0.030, length * 0.35);
                const nx = -ty / dist, ny = tx / dist;
                const slot = Math.floor(t * 22);

                ctx.beginPath();
                for (let s = 0; s <= 5; s++) {
                    const sf = s / 5;
                    const rr = startR + length * sf;
                    const env = Math.sin(Math.PI * sf);
                    const off = env * jitter * noise1(sf * 4.2 + this.seed + i * 9.7 + slot * 2.3);
                    const x = Math.cos(target.angle) * rr + nx * off;
                    const y = Math.sin(target.angle) * rr + ny * off;
                    s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
                }

                ctx.strokeStyle = COLOR_DEEP;
                ctx.lineWidth = Math.max(3, R * 0.018);
                ctx.globalAlpha = tendril * 0.25;
                ctx.stroke();

                ctx.strokeStyle = COLOR_CORE;
                ctx.lineWidth = Math.max(1, R * 0.0045);
                ctx.globalAlpha = tendril * 0.85;
                ctx.stroke();
            }

            if (flash > 0.02) {
                const u = 1 - flash;
                ctx.save();
                ctx.translate(tx, ty);
                ctx.globalAlpha = flash * 0.60;
                this.drawSprite(ctx, BakeLayer.HOT, R * 0.11 * (0.8 + flash * 0.8));
                ctx.restore();

                ctx.globalAlpha = flash * 0.50;
                ctx.strokeStyle = COLOR_CORE;
                ctx.lineWidth = Math.max(1, R * 0.004);
                ctx.beginPath();
                ctx.arc(tx, ty, R * (0.02 + 0.08 * u), 0, TAU);
                ctx.stroke();
            }
        }
    }

    private buildBolt(b: Bolt, len: number, slot: number, waveP: number): void {
        const R = this.radius;
        const segs = this.segCount;
        const a = b.angle + 0.05 * noise1(slot * 0.7 + b.seed);
        const nx = Math.cos(a), ny = Math.sin(a);
        const px = -ny, py = nx;
        const jitter = R * 0.085 * b.jitter * (1 - 0.30 * waveP);
        const pts = b.pts;
        pts.length = 0;

        for (let s = 0; s <= segs; s++) {
            const sf = s / segs;
            const env = Math.pow(Math.sin(Math.PI * sf), 0.65);
            const off = env * jitter * (
                0.68 * noise1(sf * 3.6 + b.seed + slot * 1.9)
                + 0.32 * noise1(sf * 8.2 + b.seed * 1.7 + slot * 2.7)
            ) + env * b.curve * len * 0.075;

            const rr = len * sf;
            pts.push(nx * rr + px * off, ny * rr + py * off);
        }
    }

    private strokeRing(
        ctx: CanvasRenderingContext2D,
        r: number,
        width: number,
        color: string,
        alpha: number,
    ): void {
        if (r <= 0.5 || alpha <= 0) return;

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        this.ringPath(ctx, r);
    }

    private ringPath(ctx: CanvasRenderingContext2D, r: number): void {
        const N = 56;
        ctx.beginPath();

        for (let i = 0; i <= N; i++) {
            const a = (i / N) * TAU;
            const wob = 1
                + 0.016 * noise1(a * 2.6 + this.coreSeed)
                + 0.006 * noise1(a * 6.4 + this.coreSeed * 2);
            const rr = r * wob;
            const x = Math.cos(a) * rr;
            const y = Math.sin(a) * rr;
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }

        ctx.stroke();
    }

    private drawSprite(
        ctx: CanvasRenderingContext2D,
        layer: BakeLayer,
        size: number,
    ): void {
        if (size <= 0.5) return;
        const bitmap = FancyEmpBurst.bake(layer);
        ctx.drawImage(bitmap, -size * 0.5, -size * 0.5, size, size);
    }

    private drawSpriteAt(
        ctx: CanvasRenderingContext2D,
        layer: BakeLayer,
        x: number,
        y: number,
        size: number,
    ): void {
        if (size <= 0.5) return;
        const bitmap = FancyEmpBurst.bake(layer);
        ctx.drawImage(bitmap, x - size * 0.5, y - size * 0.5, size, size);
    }

    private static bake(layer: BakeLayer): ImageBitmap {
        const cache = FancyEmpBurst.BAKE_CACHE;
        const cached = cache.get(layer);
        if (cached) return cached;

        const half = layer === BakeLayer.DOT ? 32 : 128;
        const bitmap = buildSprite(
            new AABB(-half, -half, half, half),
            FancyEmpBurst.drawBake,
            layer,
        );
        cache.set(layer, bitmap);
        return bitmap;
    }

    private static drawBake(ctx: SpriteCtx, layer: BakeLayer): void {
        const half = layer === BakeLayer.DOT ? 32 : 128;
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, half);

        if (layer === BakeLayer.GLOW) {
            gradient.addColorStop(0.00, 'rgba(255,255,255,1)');
            gradient.addColorStop(0.12, 'rgba(215,245,255,0.92)');
            gradient.addColorStop(0.32, 'rgba(105,200,255,0.42)');
            gradient.addColorStop(0.60, 'rgba(40,110,255,0.12)');
            gradient.addColorStop(1.00, 'rgba(10,30,90,0)');
        } else if (layer === BakeLayer.HOT) {
            gradient.addColorStop(0.00, 'rgba(255,255,255,1)');
            gradient.addColorStop(0.18, 'rgba(240,254,255,0.95)');
            gradient.addColorStop(0.42, 'rgba(150,230,255,0.55)');
            gradient.addColorStop(0.72, 'rgba(60,150,255,0.12)');
            gradient.addColorStop(1.00, 'rgba(20,60,180,0)');
        } else {
            gradient.addColorStop(0.00, 'rgba(255,255,255,1)');
            gradient.addColorStop(0.28, 'rgba(205,246,255,0.85)');
            gradient.addColorStop(0.62, 'rgba(95,190,255,0.22)');
            gradient.addColorStop(1.00, 'rgba(40,110,255,0)');
        }

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, half, 0, TAU);
        ctx.fill();
    }

    private static randomSeed(): number {
        return (Math.random() * 0x100000000) >>> 0;
    }

    static {
        if (isClient) {
            this.BAKE_CACHE = new MemoryLRU(4, (_, value) => value?.close());
            appEvent.on('cache:render:clear', () => this.BAKE_CACHE.clear());
        }
    }
}

export interface EMPBurstTarget {
    readonly angle: number;
    readonly dist: number;
}

interface BoltBranch {
    readonly at: number;
    readonly spread: number;
    readonly len: number;
    readonly seed: number;
}

interface Bolt {
    readonly angle: number;
    readonly delay: number;
    readonly travel: number;
    readonly life: number;
    readonly jitter: number;
    readonly width: number;
    readonly curve: number;
    readonly seed: number;
    readonly branches: BoltBranch[];
    readonly pts: number[];
}

interface Crawler {
    readonly a: number;
    readonly span: number;
    readonly speed: number;
    readonly seed: number;
}

interface Ion {
    readonly a: number;
    readonly v: number;
    readonly size: number;
    readonly delay: number;
    readonly life: number;
    readonly seed: number;
    readonly dir: number;
}

interface Streak {
    readonly a: number;
    readonly delay: number;
    readonly life: number;
    readonly speed: number;
    readonly len: number;
    readonly width: number;
}

interface Residual {
    readonly a: number;
    readonly len: number;
    readonly seed: number;
    readonly delay: number;
    readonly life: number;
}

const enum BakeLayer {
    GLOW,
    HOT,
    DOT,
}

function timeAtRadius(radius: number, dist: number): number {
    const q = clamp((dist / radius - 0.02) / 0.98, 0, 1);
    const waveP = 1 - Math.cbrt(1 - q);
    return WAVE_START + WAVE_DUR * waveP;
}
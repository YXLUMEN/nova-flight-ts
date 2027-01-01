import type {VisualEffect} from "./VisualEffect.ts";
import type {Entity} from "../entity/Entity.ts";
import type {Consumer} from "../type/types.ts";
import type {VisualEffectType} from "./VisualEffectType.ts";
import type {ViewRect} from "../client/render/Camera.ts";
import type {SpriteCtx} from "../client/render/cache/LRURenderCache.ts";
import {lerp, TAU} from "../utils/math/math.ts";
import {isRangeInView} from "../utils/render/render_util.ts";
import {hashFloat64, hashString} from "../utils/hash.ts";
import {buildSprite} from "../client/render/cache/RenderCache.ts";
import {isClient} from "../configs/RuntimeConfig.ts";
import {appEvent} from "../event/EventBus.ts";
import {Vec2} from "../utils/math/Vec2.ts";
import {BuiltInPath} from "../client/render/BuiltInPath.ts";
import {VisualEffectTypes} from "./VisualEffectTypes.ts";
import {MemoryLRU} from "../utils/collection/MemoryLRU.ts";
import {AABB} from "../utils/math/AABB.ts";

export class AuraEffect implements VisualEffect {
    private static readonly GLOW_BLUR = 10;
    private static readonly BAKE_PADDING = 20;
    private static BAKE_CACHE: MemoryLRU<number, ImageBitmap>;

    public bindEntity: Entity | null = null;
    public onTick: Consumer<AuraEffect> | null = null;
    public dispose: Consumer<void> | null = null;

    private x: number;
    private y: number;
    private readonly path: Path2D;
    private readonly radius: number;
    private readonly life: number;
    private readonly color: string;
    private age: number = 0;

    private prevT = 0;
    private t = 0;

    private readonly glowKey: number;
    private readonly bodyKey: number;
    private readonly coreKey: number;

    public constructor(center: Vec2, radius = 24, life = 1, color = '#5095ff', shape: ShieldShape = 'hexagon') {
        if (!(radius > 0)) throw new RangeError(`radius invalid "${radius}"`);

        this.x = center.x;
        this.y = center.y;
        this.radius = radius;
        this.life = life;
        this.color = color;
        this.path = BuiltInPath.get(shape)!;

        let base = hashString(shape);
        base = (base * 31 + hashString(color)) | 0;
        base = (base * 31 + hashFloat64(radius)) | 0;
        this.glowKey = (base * 31 + 3175821) | 0; // glow
        this.bodyKey = (base * 31 + 3029410) | 0; // body
        this.coreKey = (base * 31 + 3059615) | 0; // core
    }

    public getType(): VisualEffectType<AuraEffect> {
        return VisualEffectTypes.NONE;
    }

    public tick(dt: number): void {
        if (this.bindEntity?.isRemoved()) {
            this.kill();
            return;
        }

        this.prevT = this.t;
        this.t += dt;
        this.age += dt;

        const bindEntity = this.bindEntity;
        if (bindEntity) {
            this.x = bindEntity.getX();
            this.y = bindEntity.getY();
        }

        this.onTick?.(this);
    }

    public render(ctx: CanvasRenderingContext2D, tickDelta: number): void {
        const t = lerp(tickDelta, this.prevT, this.t);

        let x = this.x;
        let y = this.y;
        const bindEntity = this.bindEntity;
        if (bindEntity) {
            x = lerp(tickDelta, bindEntity.prevX, bindEntity.getX());
            y = lerp(tickDelta, bindEntity.prevY, bindEntity.getY());
        }

        const pulse = 0.7 + 0.3 * Math.sin(t * TAU * 1.2);
        // radius 是"外接半径": 归一化路径的范围是 [-1,1], 故缩放系数即 r
        const r = this.radius * (0.97 + 0.03 * pulse);
        // 位图按基准半径烘焙, 绘制时按 r / radius 缩放
        const k = r / this.radius;
        const half = (this.radius + AuraEffect.BAKE_PADDING) * k;

        const glow = this.layer(AuraLayer.GLOW);
        const body = this.layer(AuraLayer.BODY);
        const core = this.layer(AuraLayer.CORE);

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 0.4);
        ctx.globalCompositeOperation = 'lighter';
        // 位图里已含阴影; 清掉可能由调用方遗留的 shadow, 避免给三张 blit 再叠阴影
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';

        // 外辉光: shadowBlur 已烘进位图, 这里只做一次 blit
        const total = half * 2;
        ctx.globalAlpha = 0.3 + 0.2 * pulse;
        ctx.drawImage(glow, -half, -half, total, total);

        // 主体描边
        ctx.globalAlpha = 0.85 + 0.15 * pulse;
        ctx.drawImage(body, -half, -half, total, total);

        // 白热内芯高光
        ctx.globalAlpha = 0.35 + 0.25 * pulse;
        ctx.drawImage(core, -half, -half, total, total);

        ctx.restore();
    }

    public shouldRender(view: ViewRect): boolean {
        return isRangeInView(this.x, this.y, this.radius, view);
    }

    public isAlive(): boolean {
        return this.age < this.life;
    }

    public kill(): void {
        this.dispose?.();
        this.bindEntity = null;
        this.age = this.life;
    }

    public reset() {
        this.age = 0;
    }

    private layer(layer: AuraLayer): ImageBitmap {
        const key = layer === AuraLayer.GLOW ? this.glowKey
            : layer === AuraLayer.BODY ? this.bodyKey : this.coreKey;

        const cached = AuraEffect.BAKE_CACHE.get(key);
        if (cached) return cached;

        const edge = this.radius + AuraEffect.BAKE_PADDING;
        const bitmap = buildSprite(new AABB(-edge, -edge, edge, edge), AuraEffect.drawLayer, this, layer);
        AuraEffect.BAKE_CACHE.set(key, bitmap);
        return bitmap;
    }

    private static drawLayer(ctx: SpriteCtx, effect: AuraEffect, layer: AuraLayer): void {
        // 注意: lineWidth / setLineDash 会随 CTM 缩放, 必须用 invR 反向补偿,
        // 否则实体会越大线越粗: shadowBlur 不受 CTM 影响, 保持恒定即可.
        const invR = 1 / effect.radius;

        ctx.scale(effect.radius, effect.radius);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        switch (layer) {
            case AuraLayer.GLOW:
                ctx.strokeStyle = effect.color;
                ctx.shadowColor = effect.color;
                ctx.shadowBlur = AuraEffect.GLOW_BLUR;
                ctx.lineWidth = 5 * invR;
                ctx.stroke(effect.path);
                return;
            case AuraLayer.BODY:
                ctx.strokeStyle = effect.color;
                ctx.lineWidth = 2 * invR;
                ctx.stroke(effect.path);
                return;
            case AuraLayer.CORE:
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 0.9 * invR;
                ctx.stroke(effect.path);
                return;
        }
    }

    static {
        if (isClient) {
            this.BAKE_CACHE = new MemoryLRU(32, (_, v) => v?.close());
            appEvent.on('cache:render:clear', () => this.BAKE_CACHE.clear());
        }
    }
}

const enum AuraLayer {
    GLOW,
    BODY,
    CORE,
}

type ShieldShape = 'bracket' | 'hexagon';
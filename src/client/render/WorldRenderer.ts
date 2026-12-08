import type {NovaFlightClient} from "../NovaFlightClient.ts";
import type {ClientWorld} from "../ClientWorld.ts";
import type {VisualEffect} from "../../effect/VisualEffect.ts";
import type {Consumer} from "../../type/types.ts";
import {lerp} from "../../utils/math/math.ts";
import {defaultLayers} from "../../configs/StarfieldConfig.ts";
import {ClientWindow} from "./ClientWindow.ts";
import {StarField} from "../../effect/StarField.ts";
import {EntityRenderers} from "./entity/EntityRenderers.ts";
import {World} from "../../world/World.ts";
import {BlockMapRender} from "./BlockMapRender.ts";
import {WorldEntityRenderer} from "./WorldEntityRenderer.ts";
import {DebugRenderer} from "./DebugRenderer.ts";
import {DamagePopup} from "./ui/DamagePopup.ts";
import {ParticleEngine} from "../../effect/particle/ParticleEngine.ts";
import {Flags} from "../../utils/collection/Flags.ts";
import {appEvent} from "../../event/EventBus.ts";
import {ClearRenderCacheEvent} from "../../event/events/ClearRenderCacheEvent.ts";

export class WorldRenderer {
    private readonly client: NovaFlightClient;
    private readonly window: ClientWindow;

    private world: ClientWorld | null = null;

    private readonly entityRenderer: WorldEntityRenderer;
    private readonly debugRenderer: DebugRenderer;
    private readonly effects: VisualEffect[] = [];
    private readonly damagePopup: DamagePopup;
    private readonly starField: StarField;

    public readonly debugFlag = new Flags();
    public readonly particleEngine: ParticleEngine;

    private mapRender: BlockMapRender | null = null;
    private clearCacheTimer: number | undefined = undefined;

    private disableRender = 0;
    private bypassDisable = false;

    public constructor(client: NovaFlightClient) {
        this.client = client;
        this.window = client.window;

        this.entityRenderer = new WorldEntityRenderer(client);
        this.debugRenderer = new DebugRenderer();
        this.particleEngine = new ParticleEngine(1024);
        this.damagePopup = new DamagePopup();
        this.starField = new StarField(128, defaultLayers, 8);
        this.starField.init(this.window.camera);

        this.window.onResize(() => {
            if (this.disableRender === 0) return;
            this.bypassDisable = true;
            requestAnimationFrame(() => {
                requestAnimationFrame(() => this.bypassDisable = false);
            });
        });
    }

    public disable(): Consumer<void> {
        this.disableRender++;
        let consumed = false;
        return () => {
            if (consumed) return;
            consumed = true;
            this.disableRender = Math.max(0, this.disableRender - 1);
        };
    }

    public setWorld(world: ClientWorld | null) {
        this.world = world;

        this.effects.forEach(effect => effect.kill());
        this.effects.length = 0;
        this.particleEngine.setWorld(world);
        this.damagePopup.dispose();
        this.mapRender?.dispose();
        this.mapRender = world === null ? null : new BlockMapRender(world.getMap());
        this.disableRender = 0;

        clearTimeout(this.clearCacheTimer);
        if (world !== null) return;
        this.clearCacheTimer = setTimeout(() => {
            EntityRenderers.clearCache();
            this.particleEngine.clearCache();
            appEvent.emit(new ClearRenderCacheEvent());
        }, 30_000);
    }

    public tick(dt: number, fixed: number) {
        const camera = this.client.window.camera;
        if (this.client.player) {
            camera.tick(this.client.player.positionRef, dt);
        }

        for (let i = this.effects.length - 1; i >= 0; i--) {
            const effect = this.effects[i];
            effect.tick(dt, fixed);
            if (effect.isAlive()) continue;
            effect.kill();
            this.effects[i] = this.effects[this.effects.length - 1];
            this.effects.pop();
        }

        this.particleEngine.tick(dt);
        this.starField.update(dt, camera);
        this.damagePopup.tick();
    }

    public addDamagePopup(
        x: number, y: number,
        value: number,
        color: string,
        life: number,
        entityId?: number,
        force?: boolean,
    ) {
        this.damagePopup.spawnPopup(x, y, value, color, life, entityId, force);
    }

    public addEffect(effect: VisualEffect) {
        this.effects.push(effect);
    }

    public render(alpha: number) {
        if (!this.world) return;
        if (!this.bypassDisable && this.disableRender > 0) return;

        const ctx = this.window.ctx;
        ctx.clearRect(0, 0, ClientWindow.viewWidth, ClientWindow.viewHeight);

        this.starField.render(ctx, this.window.camera, alpha);

        const camera = this.window.camera;
        const viewRect = camera.viewRect;
        const offset = camera.viewOffset;
        const lastOffset = camera.lastViewOffset;
        const ox = lerp(alpha, lastOffset.x, offset.x);
        const oy = lerp(alpha, lastOffset.y, offset.y);

        ctx.save();
        ctx.translate(-ox, -oy);

        // 背景层
        const world = this.world;
        this.renderBackground(ctx);
        this.mapRender!.render(ctx, viewRect);
        this.entityRenderer.renderEntities(ctx, viewRect, world, alpha);

        // 特效
        for (let i = 0; i < this.effects.length; i++) {
            const effect = this.effects[i];
            if (!effect.shouldRender(viewRect)) continue;
            effect.render(ctx, alpha);
        }
        this.particleEngine.render(ctx, alpha);

        // 其他玩家
        this.entityRenderer.renderOtherPlayer(ctx, viewRect, world, alpha);

        // 主要玩家
        const player = this.client.player;
        if (player) this.entityRenderer.renderMainPlayer(ctx, world, player, alpha);

        if (this.debugFlag.any()) {
            this.debugRenderer.render(ctx, viewRect, this.debugFlag, world, alpha);
        }

        this.window.hud.renderMainWeapon(ctx, alpha);
        this.damagePopup.render(ctx, alpha); // 修改了字体且未还原
        ctx.restore();

        this.window.hud.render(ctx, alpha);
        this.window.hud.renderPointer(ctx, this.client);
    }

    private renderBackground(ctx: CanvasRenderingContext2D) {
        const v = this.window.camera.viewRect;

        // 网格
        const gridSize = 80;

        const startX = Math.floor(v.left / gridSize) * gridSize;
        const endX = Math.ceil(v.right / gridSize) * gridSize;
        const startY = Math.floor(v.top / gridSize) * gridSize;
        const endY = Math.ceil(v.bottom / gridSize) * gridSize;

        ctx.strokeStyle = "rgba(137,183,255,0.06)";

        ctx.beginPath();
        for (let x = startX; x <= endX; x += gridSize) {
            ctx.moveTo(x, v.top);
            ctx.lineTo(x, v.bottom);
        }
        for (let y = startY; y <= endY; y += gridSize) {
            ctx.moveTo(v.left, y);
            ctx.lineTo(v.right, y);
        }
        ctx.stroke();

        // 边界线
        ctx.strokeStyle = "rgba(230,240,255,0.3)";
        ctx.beginPath();
        ctx.rect(0, 0, World.MAP_WIDTH, World.MAP_HEIGHT);
        ctx.stroke();
    }

    public onBlockChange(): void {
        this.mapRender?.markDirty();
    }
}
import type {SpecialWeapon} from "../../../item/weapon/SpecialWeapon.ts";
import type {LocalPlayerEntity} from "../../entity/LocalPlayerEntity.ts";
import type {PlayerEntity} from "../../../entity/player/PlayerEntity.ts";
import type {ItemStack} from "../../../item/ItemStack.ts";
import {clamp, lerp} from "../../../utils/math/math.ts";
import {NovaFlightClient} from "../../NovaFlightClient.ts";
import {InventoryRender} from "../../inventory/InventoryRender.ts";
import {Weapon} from "../../../item/weapon/Weapon.ts";
import {Crosshair} from "./Crosshair.ts";
import {TranslatableText} from "../../../i18n/TranslatableText.ts";
import {UiFramework} from "./UiFramework.ts";
import {LockAlert} from "./LockAlert.ts";
import {EdgeGlowEffect} from "../../../effect/EdgeGlowEffect.ts";
import {InventoryProxy} from "../../page/compound/InventoryProxy.ts";

export class HUD extends UiFramework {
    private readonly font: string = '14px/1.2 system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    private readonly hudColor: string = '#fff';
    private readonly texts: HUDText = new HUDText();

    private readonly crosshair: Crosshair = new Crosshair();
    private readonly lockAlert: LockAlert = new LockAlert();

    private player: LocalPlayerEntity | null = null;
    private inventoryRender: InventoryRender | null = null;
    private damageOverlay: EdgeGlowEffect | null = null;

    // HUD 布局参数
    private readonly barWidth = 140;
    private readonly barHeight = 10;
    private displayHealth: number = 0;

    public override setSize(w: number, h: number) {
        super.setSize(w, h);
        this.lockAlert.setPos(this.halfW - 60, this.height - 60);
        this.inventoryRender?.setSize(w, h);
    }

    public setPlayer(player: LocalPlayerEntity | null): void {
        this.player = player;
        this.inventoryRender?.destroy();
        this.inventoryRender = null;
        this.damageOverlay?.kill();
        this.damageOverlay = null;

        if (player) {
            this.inventoryRender = new InventoryRender(player);
            this.inventoryRender.setSize(this.width, this.height);
            player.inventoryProxy = new InventoryProxy(player, this.inventoryRender);
            this.damageOverlay = new EdgeGlowEffect('#ff3333', 24, 0.6, 0.4);
            this.damageOverlay.kill(); // 确保第一次触发被推入特性队列
        }
    }

    public tick(tickDelta: number) {
        if (!this.player) return;

        const realHealth = this.player.getHealth();
        const speed = tickDelta * Math.max(this.displayHealth - realHealth, 4);
        if (this.displayHealth > realHealth) {
            this.displayHealth = Math.max(realHealth, this.displayHealth - speed);
        } else {
            this.displayHealth = realHealth;
        }

        this.crosshair.tick(this.player);
    }

    public render(ctx: CanvasRenderingContext2D, alpha: number): void {
        const client = NovaFlightClient.instance();
        const world = client.world;
        if (!world || world.isOver() || !this.player) return;

        ctx.save();
        ctx.font = this.font;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = this.hudColor;

        let x = 20;
        let y = 20;

        const uo = client.window.camera.uiOffset;
        const luo = client.window.camera.lastUiOffset;
        const uox = lerp(alpha, luo.x, uo.x);
        const uoy = lerp(alpha, luo.y, uo.y);

        ctx.translate(uox, uoy);
        ctx.fillText(this.texts.score(this.player.getScore()), x, y);
        y += 20;

        if (this.player.isDevMode()) {
            ctx.fillText(this.texts.debugMode.toString(), x, y);
            y += 20;
        }
        y += 4;

        this.renderHealth(ctx, this.player, x, y);
        y += this.barHeight + 16;

        // 武器冷却条
        const items = this.player.getActiveSpecials();
        if (items.length > 0) {
            const quickFire = this.player.getQuickFire();
            for (const item of items) {
                const stack = this.player.getItem(item);
                if (stack.isEmpty() || item.getMaxCooldown(stack) <= 0) continue;

                this.drawBar(ctx, x, y, this.barWidth, this.barHeight, item, stack);
                if (item === quickFire) {
                    ctx.strokeStyle = "yellow";
                    ctx.lineWidth = 2;
                    ctx.strokeRect(x - 2, y - 2, this.barWidth + 4, this.barHeight + 4);
                }

                y += this.barHeight + 8;
            }
        }

        ctx.restore();

        if (this.player.approachMissile.size > 0) {
            this.lockAlert.render(ctx, 2);
        } else if (this.player.lockedMissile.size > 0) {
            this.lockAlert.render(ctx, 1);
        }

        this.inventoryRender!.render(ctx);
    }

    private renderHealth(ctx: CanvasRenderingContext2D, player: PlayerEntity, x: number, y: number) {
        // 生命值
        const maxHealth = player.getMaxHealth();
        const realRatio = clamp(player.getHealth() / maxHealth, 0, 1);
        const displayRatio = clamp(this.displayHealth / maxHealth, 0, 1);

        const shieldAmount = player.getShieldAmount();
        const maxShield = player.getMaxShield();
        const shieldRatio = maxShield > 0 ? clamp(shieldAmount / maxShield, 0, 1) : 0;

        // 背景
        ctx.fillStyle = 'rgb(255 255 255 / 0.12)';
        ctx.fillRect(x, y, this.barWidth, this.barHeight);

        // 白色缓冲条
        ctx.fillStyle = '#fff';
        ctx.fillRect(x, y, (this.barWidth * displayRatio) | 0, this.barHeight);

        // 红色当前血条
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(x, y, (this.barWidth * realRatio) | 0, this.barHeight);

        // 护盾
        if (shieldRatio > 0) {
            const shieldWidth = (this.barWidth * shieldRatio) | 0;

            ctx.fillStyle = 'rgb(80 149 255 / 0.8)';
            ctx.fillRect(x, y, shieldWidth, this.barHeight);
        }

        // 文字
        ctx.fillStyle = this.hudColor;
        ctx.fillText(this.texts.health.toString(), x + this.barWidth + 8, y - 1);
    }

    public renderMainWeapon(ctx: CanvasRenderingContext2D, tickDelta: number) {
        if (!this.player) return;

        const stack = this.player.getCurrentItem();
        const item = stack.getItem();

        if (stack.isEmpty() || !(item instanceof Weapon)) return;
        this.crosshair.update(this.player, stack, item, tickDelta);

        const pos = this.player.getLerpPos(tickDelta);
        const anchorX = Math.floor(pos.x + this.player.getDimensions().halfWidth + 12);

        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = this.font;

        ctx.fillStyle = item.getUiColor(stack) ?? '#fff';
        ctx.globalAlpha = 0.6;
        ctx.fillRect(anchorX, pos.y, (64 * this.crosshair.displayRatio) | 0, 2);

        ctx.fillStyle = this.hudColor;

        const name = item.getName().toString();
        ctx.fillText(name, anchorX, pos.y - 16);

        const textWidth = ctx.measureText(name).width + anchorX + 8;

        if (stack.isDamageable()) {
            const currentAmmo = stack.getDurability();
            const maxAmmo = stack.getMaxDurability();
            if (currentAmmo / maxAmmo <= 0.2) ctx.fillStyle = '#ff0000';
            ctx.fillText(`${currentAmmo}/${maxAmmo}`, textWidth, pos.y - 16);
        } else {
            ctx.fillText('\u221e', textWidth, pos.y - 16);
        }

        ctx.restore();
    }

    private drawBar(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        item: SpecialWeapon,
        stack: ItemStack
    ) {
        const ratio = clamp(1 - item.getCooldown(stack) / item.getMaxCooldown(stack), 0, 1);
        // 背景槽
        ctx.fillStyle = 'rgb(255 255 255 / 0.12)';
        ctx.fillRect(x, y, w, h);

        // 进度
        ctx.fillStyle = item.getUiColor(stack);
        ctx.fillRect(x, y, (w * ratio) | 0, h);

        // 文本标签
        ctx.fillStyle = this.hudColor;
        ctx.fillText(item.getName().toString(), x + w + 8, y - 1);
    }

    public renderPointer(ctx: CanvasRenderingContext2D, client: NovaFlightClient): void {
        this.crosshair.render(ctx, client);
    }

    public onPlayerDamage(damage: number) {
        const client = NovaFlightClient.instance();
        const world = client.world;
        if (!world) return;

        const shake = clamp(damage * 0.3, 0.1, 0.5);
        client.window.camera.addShake(shake, 0.5);

        if (this.damageOverlay!.isAlive()) return;
        this.damageOverlay!.reset();
        world.addEffect(null, this.damageOverlay!);
    }

    public destroy() {
        this.player = null;
        this.inventoryRender?.destroy();
        this.inventoryRender = null;
    }
}

class HUDText {
    public readonly health = TranslatableText.of('hud.health');
    public readonly debugMode = TranslatableText.of('hud.debug_mode');
    public readonly scoreTrans = TranslatableText.of('hud.score');
    private scoreCache = '';
    private lastScore = 0;

    public score(v: number) {
        if (this.lastScore === v) return this.scoreCache;
        this.lastScore = v;
        this.scoreCache = `${this.scoreTrans.toString()}: ${v}`;
        return this.scoreCache;
    }
}
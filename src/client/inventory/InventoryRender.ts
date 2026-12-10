import type {LocalPlayerEntity} from "../entity/LocalPlayerEntity.ts";
import {ItemStack} from "../../item/ItemStack.ts";
import {ClientInventory} from "./ClientInventory.ts";
import {ModelManager} from "../render/model/ModelManager.ts";
import {UiFramework} from "../render/ui/UiFramework.ts";
import {DataComponents} from "../../component/DataComponents.ts";

const ICON_SIZE = 38;
const SLOT_SIZE = 46;
const HASH_SLOT_SIZE = 23;
const SLOT_PADDING = 6;
const HOTBAR_MARGIN_BOTTOM = 20;
const INVENTORY_GRID_COLS = 6;

export class InventoryRender extends UiFramework {
    private readonly player: LocalPlayerEntity;
    private readonly inventory: ClientInventory;

    public slot: number | null = null;
    private pointerItem: ItemStack = ItemStack.EMPTY;
    private hotbarLen: number = 0;
    private totalSize: number = 0;
    private specialLen: number = 0;
    private slotPositions: Float32Array | null = null;

    public constructor(player: LocalPlayerEntity) {
        super();
        this.player = player;
        this.inventory = player.clientInventory;
    }

    public render(ctx: CanvasRenderingContext2D): void {
        if (!this.inventory.isOpen || !this.slotPositions) return;

        const inventory = this.inventory.getInventory();
        const hotbarLen = inventory.hotbarLength();
        const specialLen = inventory.tickSlotsLen();
        const totalSize = inventory.maxSize();
        if (hotbarLen !== this.hotbarLen || totalSize !== this.totalSize) {
            this.recalculateLayout(hotbarLen, specialLen, totalSize);
        }

        ctx.save();
        ctx.fillStyle = 'rgb(0 0 0 / 0.45)';
        ctx.fillRect(0, 0, this.width, this.height);

        for (let i = 0; i < totalSize; i++) {
            const x = this.slotPositions[i * 2];
            const y = this.slotPositions[i * 2 + 1];
            const item = inventory.getItem(i);
            const selected = inventory.getSelectedSlot() === i;
            this.renderSlot(ctx, x, y, item, selected, this.hotbarLen <= i && i < this.specialLen);
        }

        const held = this.inventory.getHeldItem();
        if (!held.isEmpty()) {
            const pointer = this.player.inventoryProxy.pointer;
            this.renderItem(ctx, pointer.x - HASH_SLOT_SIZE, pointer.y - HASH_SLOT_SIZE, held);
        }

        if (!this.pointerItem.isEmpty()) {
            const pointer = this.player.inventoryProxy.pointer;
            this.renderItemTooltip(ctx, pointer.x, pointer.y, this.pointerItem);
        }

        ctx.restore();
    }

    private renderItemTooltip(ctx: CanvasRenderingContext2D, mx: number, my: number, item: ItemStack): void {
        const mainFont = 'bold 16px Arial';
        const subFont = '12px Arial';
        const padding = 16;
        const lineGap = 4;

        const customName = item.get(DataComponents.CUSTOM_NAME);
        const itemName = customName ? customName : item.getItem().getName().toString();
        const namespace = item.getItem().getRegistryEntry().getRegistryKey().getValue().getNamespace();

        ctx.font = mainFont;
        const nameMetrics = ctx.measureText(itemName);
        const nameWidth = nameMetrics.width;
        const nameHeight = 16;
        ctx.font = subFont;
        const subMetrics = ctx.measureText(namespace);
        const subWidth = subMetrics.width;
        const subHeight = 12;

        const tooltipWidth = Math.max(nameWidth, subWidth) + padding * 2;
        const tooltipHeight = nameHeight + subHeight + lineGap + padding * 2;
        let x = mx + 10;
        let y = my + 10;
        if (x + tooltipWidth > this.width) {
            x = mx - tooltipWidth - 10;
        }
        if (y + tooltipHeight > this.height) {
            y = my - tooltipHeight - 10;
        }
        if (x < 0) x = 0;
        if (y < 0) y = 0;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.strokeStyle = '#444';
        ctx.fillRect(x, y, tooltipWidth, tooltipHeight);
        ctx.strokeRect(x, y, tooltipWidth, tooltipHeight);

        ctx.font = mainFont;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(itemName, x + padding, y + padding);

        ctx.font = subFont;
        ctx.fillStyle = '#aaa';
        ctx.fillText(namespace, x + padding, y + padding + nameHeight + lineGap);
    }

    private renderSlot(ctx: CanvasRenderingContext2D, x: number, y: number, item: ItemStack, selected: boolean, isSpecialSlot: boolean): void {
        ctx.fillStyle = '#222';
        ctx.fillRect(x, y, SLOT_SIZE, SLOT_SIZE);

        if (selected) {
            ctx.strokeStyle = '#888';
            ctx.lineWidth = 3;
        } else if (isSpecialSlot) {
            ctx.strokeStyle = '#D4AF37';
            ctx.lineWidth = 2;
        } else {
            ctx.strokeStyle = '#444';
            ctx.lineWidth = 2;
        }
        ctx.strokeRect(x, y, SLOT_SIZE, SLOT_SIZE);

        if (item.isEmpty()) return;
        this.renderItem(ctx, x, y, item);
    }

    private renderItem(ctx: CanvasRenderingContext2D, x: number, y: number, item: ItemStack): void {
        const model = ModelManager.getItemModel(item.getItem());
        ctx.drawImage(model.getLayer0(), x + 4, y + 4, ICON_SIZE, ICON_SIZE);
    }

    private recalculateLayout(hotbarLen: number, specialLen: number, totalSize: number): void {
        this.hotbarLen = hotbarLen;
        this.specialLen = specialLen;
        this.totalSize = totalSize;

        const backpackSize = Math.max(0, totalSize - hotbarLen);
        const rows = Math.ceil(backpackSize / INVENTORY_GRID_COLS);
        const gridWidth = INVENTORY_GRID_COLS * (SLOT_SIZE + SLOT_PADDING) - SLOT_PADDING;
        const gridHeight = rows * (SLOT_SIZE + SLOT_PADDING) - SLOT_PADDING;

        const startX = (this.width - gridWidth) / 2;
        const startY = (this.height - gridHeight) / 2 - 60;

        const hotbarStartX = (this.width - hotbarLen * (SLOT_SIZE + SLOT_PADDING) + SLOT_PADDING) / 2;

        if (this.slotPositions === null || this.slotPositions.length !== totalSize * 2) {
            this.slotPositions = new Float32Array(totalSize * 2);
        }

        for (let i = 0; i < totalSize; i++) {
            let x: number, y: number;
            if (i < hotbarLen) {
                x = hotbarStartX + i * (SLOT_SIZE + SLOT_PADDING);
                y = this.height - HOTBAR_MARGIN_BOTTOM - SLOT_SIZE;
            } else {
                const idx = i - hotbarLen;
                const row = Math.floor(idx / INVENTORY_GRID_COLS);
                const col = idx % INVENTORY_GRID_COLS;
                x = startX + col * (SLOT_SIZE + SLOT_PADDING);
                y = startY + row * (SLOT_SIZE + SLOT_PADDING);
            }
            this.slotPositions[i * 2] = x;
            this.slotPositions[i * 2 + 1] = y;
        }
    }

    private getSlotAt(x: number, y: number): number | null {
        if (this.slotPositions === null) return null;

        for (let i = 0; i < this.totalSize; i++) {
            const slotX = this.slotPositions[i * 2];
            const slotY = this.slotPositions[i * 2 + 1];

            if (
                x >= slotX &&
                x <= slotX + SLOT_SIZE &&
                y >= slotY &&
                y <= slotY + SLOT_SIZE
            ) {
                return i;
            }
        }
        return null;
    }

    public tick(): void {
        const pointer = this.player.inventoryProxy.pointer;
        const slot = this.getSlotAt(pointer.x, pointer.y);

        this.slot = slot;
        if (slot === null) {
            this.pointerItem = ItemStack.EMPTY;
            return;
        }
        this.pointerItem = this.inventory.getInventory().getItem(slot);
    }

    public override setSize(w: number, h: number): void {
        super.setSize(w, h);

        const inventory = this.inventory.getInventory();
        this.recalculateLayout(inventory.hotbarLength(), inventory.tickSlotsLen(), inventory.maxSize());
    }

    public destroy(): void {
        this.slotPositions = null;
    }
}
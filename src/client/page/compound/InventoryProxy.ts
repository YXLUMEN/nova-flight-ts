import type {LocalPlayerEntity} from "../../entity/LocalPlayerEntity.ts";
import {empty} from "../../../utils/util.ts";
import {PageSection} from "../PageSection.ts";
import {InputBindings} from "../../input/InputBindings.ts";
import {NovaFlightClient} from "../../NovaFlightClient.ts";
import {MutVec2} from "../../../utils/math/MutVec2.ts";
import {Settings} from "../../settings/Settings.ts";
import type {InventoryRender} from "../../inventory/InventoryRender.ts";

export class InventoryProxy extends PageSection implements EventListenerObject {
    public readonly pointer: MutVec2;
    private readonly player: LocalPlayerEntity;
    private readonly render: InventoryRender;
    private recover = empty;

    public constructor(player: LocalPlayerEntity, render: InventoryRender) {
        super('inventory-proxy');
        this.player = player;
        this.render = render;
        this.pointer = MutVec2.zero();
        this.closeOnEscape = true;
    }

    protected override onOpened() {
        // 需要高频读,所以不用 this.isShow
        window.addEventListener('pointerdown', this);
        window.addEventListener('pointermove', this);
        this.player.clientInventory.isOpen = true;
        NovaFlightClient.instance().setPause(true);

        this.recover();
        Settings.FPS.temp(60).inspect(c => this.recover = c);
    }

    protected override onClosed() {
        this.player.clientInventory.reset();
        this.player.clientInventory.isOpen = false;

        this.recover();
        this.recover = empty;
        NovaFlightClient.instance().setPause(false);
        window.removeEventListener('pointerdown', this);
        window.removeEventListener('pointermove', this);
    }

    public override keyDown(event: KeyboardEvent): boolean {
        if (InputBindings.INVENTORY_DISPLAY.match(event.code)) {
            this.close();
            return true;
        }
        return super.keyDown(event);
    }

    public handleEvent(event: PointerEvent) {
        if (event.type === 'pointermove') {
            this.render.tick();
            this.pointer.set(event.offsetX, event.offsetY);
        }

        if (event.pressure <= 0) return;
        const slot = this.render.slot;
        if (slot !== null) this.player.clientInventory.interactWithSlot(slot, event);
    }
}
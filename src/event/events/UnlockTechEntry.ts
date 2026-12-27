import {GameEvent} from "./GameEvent.ts";
import type {Holder} from "../../registry/Holder.ts";
import type {Tech} from "../../world/tech/Tech.ts";

export class UnlockTechEntry extends GameEvent {
    public readonly tech: Holder<Tech>;

    public constructor(tech: Holder<Tech>) {
        super('player:tech:unlock_entry');
        this.tech = tech;
    }
}
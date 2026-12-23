import type {RegistryManager} from "../../registry/RegistryManager.ts";
import type {RegistryEntry} from "../../registry/tag/RegistryEntry.ts";
import {Registry} from "../../registry/Registry.ts";
import {Upgrade, type UpgradeBuilder} from "./Upgrade.ts";
import {Identifier} from "../../registry/Identifier.ts";
import {Items} from "../Items.ts";
import {Registries} from "../../registry/Registries.ts";

export class Upgrades {
    public static CAPACITOR: RegistryEntry<Upgrade>;

    public static init(_manager: RegistryManager) {
        this.CAPACITOR = this.register('capacitor',
            Upgrade.builder()
                .support([Items.EMP_WEAPON.registryEntry])
        );
        Object.freeze(this);
    }

    private static register(name: string, builder: UpgradeBuilder) {
        const id = Identifier.ofVanilla(name);
        return Registry.registerReferenceById(Registries.UPGRADE, id, builder.build(id));
    }
}
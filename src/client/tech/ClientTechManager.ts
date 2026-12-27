import type {Holder} from "../../registry/Holder.ts";
import type {Tech} from "../../world/tech/Tech.ts";
import type {Constructor} from "../../type/types.ts";
import type {ClientApplyTech} from "./ClientApplyTech.ts";
import type {LocalPlayerEntity} from "../entity/LocalPlayerEntity.ts";
import {Techs} from "../../world/tech/Techs.ts";
import {TechSteeringGear} from "./apply/TechSteeringGear.ts";
import {TechFireCC} from "./apply/TechFireCC.ts";
import {TechBC} from "./apply/TechBC.ts";
import {TechFollow} from "./apply/TechFollow.ts";
import {TechDeflectorClient} from "./apply/TechDeflectorClient.ts";

export class ClientTechManager {
    private static readonly techMap: Map<Holder<Tech>, ClientApplyTech> = new Map();

    public static apply(tech: Holder<Tech>, player: LocalPlayerEntity): void {
        this.techMap.get(tech)?.apply(player);
    }

    public static remove(tech: Holder<Tech>, player: LocalPlayerEntity): void {
        this.techMap.get(tech)?.remove(player);
    }

    private static register(tech: Holder<Tech>, apply: Constructor<ClientApplyTech>): void {
        if (this.techMap.has(tech)) throw new Error(`TechApply ${tech} already registered.`);
        this.techMap.set(tech, new apply());
    }

    public static init() {
        this.register(Techs.STEERING_GEAR, TechSteeringGear);
        this.register(Techs.FIRE_CONTROL_COMPUTER, TechFireCC);
        this.register(Techs.BALLISTIC_CALCULATOR, TechBC);
        this.register(Techs.INSTANT_RESPONSE, TechFollow);
        this.register(Techs.DEFLECTOR, TechDeflectorClient);
    }
}
import type {WorldMutation} from "./WorldMutation.ts";
import {MutationType} from "./MutationType.ts";
import {Emp} from "./Emp.ts";
import {Registry} from "../../registry/Registry.ts";
import {Registries} from "../../registry/Registries.ts";
import {Identifier} from "../../registry/Identifier.ts";

export class Mutations {
    public static EMP: MutationType<Emp>;

    public static init() {
        this.EMP = this.registry('emp', MutationType.create(Emp.CODEC));
        Object.freeze(this);
    }

    private static registry<T extends WorldMutation>(id: string, type: MutationType<T>): MutationType<T> {
        return Registry.registerReferenceById(
            Registries.MUTATION,
            Identifier.ofVanilla(id),
            type
        ).getValue();
    }
}
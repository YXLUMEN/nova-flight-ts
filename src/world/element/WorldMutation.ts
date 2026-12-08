import type {ServerWorld} from "../../server/ServerWorld.ts";
import type {ClientWorld} from "../../client/ClientWorld.ts";
import type {MutationType} from "./MutationType.ts";

export interface WorldMutation {
    type(): MutationType<any>;

    apply(world: ServerWorld): void;

    applyClient(world: ClientWorld): void;
}
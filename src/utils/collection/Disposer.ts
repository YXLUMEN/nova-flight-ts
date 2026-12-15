import type {Consumer} from "../../type/types.ts";
import {empty} from "../util.ts";

export class Disposer implements Disposable {
    private action: Consumer<void>;
    private consumed = false;

    public constructor(action: Consumer<void>) {
        this.action = action;
    }

    public dispose() {
        if (this.consumed) return;
        this.consumed = true;
        this.action();
        this.action = empty;
    }

    public [Symbol.dispose]() {
        this.dispose();
    }
}
import type {PostTarget} from "./PostTarget.ts";
import type {IpcExecutor} from "./IpcExecutor.ts";
import type {IpcFeedback, IpcTypes} from "./IpcTypes.ts";
import {IpcFlow, type IpcRequest, type IpcResponse} from "./IpcFlow.ts";
import {Log} from "../../utils/Log.ts";
import type {Supplier} from "../../type/types.ts";

export class IpcResponser implements EventListenerObject {
    private readonly target: PostTarget<IpcResponse>;
    private readonly handlers: Map<string, IpcExecutor<any, any>> = new Map();
    private readonly disposes: Set<Supplier<Promise<void>>> = new Set();

    public constructor(target: PostTarget<IpcResponse>) {
        this.target = target;
        target.addEventListener('message', this);
    }

    public registry<K extends keyof IpcTypes>(
        name: K,
        exec: IpcExecutor<IpcTypes[K], IpcFeedback[K]>,
    ) {
        if (this.handlers.has(name)) throw new Error(name);
        this.handlers.set(name, exec);
    }

    public from(map: Map<string, IpcExecutor<any, any>>) {
        this.handlers.clear();
        for (const [key, value] of map) this.handlers.set(key, value);
    }

    public onDispose(fn: Supplier<Promise<void>>): Supplier<boolean> {
        if (this.disposes.has(fn)) throw new Error('doable register');
        this.disposes.add(fn);
        return () => this.disposes.delete(fn);
    }

    public async dispose() {
        this.handlers.clear();
        this.target.removeEventListener('message', this);
        await Promise.allSettled(this.disposes.values().map(fn => fn()));
        this.disposes.clear();
    }

    public handleEvent(event: MessageEvent): void {
        const request = event.data as IpcRequest;
        if (request.ipc !== IpcFlow.REQUEST) return;

        const handler = this.handlers.get(request.name);
        if (handler) void this.onReceive(handler, request);
        else this.missHandler(request);
    }

    private missHandler(request: IpcRequest) {
        this.target.postMessage({
            ipc: IpcFlow.RESPONSE,
            id: request.id,
            payload: null,
            err: 'Unknown ipc method',
        });
    }

    private async onReceive(handler: IpcExecutor<any, any>, request: IpcRequest) {
        try {
            const result = await handler(request.payload, this);
            if (result === null || request.silent) return;

            const options = result.transfer == null ? undefined : {transfer: result.transfer};
            this.target.postMessage({
                ipc: IpcFlow.RESPONSE,
                id: request.id,
                payload: result.payload,
            }, options);
        } catch (err) {
            if (request.silent) {
                Log.error(err);
                return;
            }

            this.target.postMessage({
                ipc: IpcFlow.RESPONSE,
                id: request.id,
                payload: null,
                err: String(err),
            });
        }
    }
}

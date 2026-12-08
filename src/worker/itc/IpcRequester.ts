import type {Consumer} from "../../type/types.ts";
import type {PostTarget} from "./PostTarget.ts";
import {IpcFlow, type IpcRequest, type IpcResponse, type RequestConfigs} from "./IpcFlow.ts";
import {AtomicInteger} from "../../utils/collection/AtomicInteger.ts";
import {Result} from "../../utils/Result.ts";
import type {IpcFeedback, IpcTypes} from "./IpcTypes.ts";

export class IpcRequester implements EventListenerObject {
    private readonly target: PostTarget<IpcRequest>;
    private readonly next = new AtomicInteger();
    private readonly tasks: Map<number, Consumer<Result<any, string>>> = new Map();

    public constructor(target: PostTarget<IpcRequest>) {
        target.addEventListener('message', this);
        this.target = target;
    }

    public require<K extends keyof IpcTypes>(
        name: K,
        payload: IpcTypes[K],
        configs?: RequestConfigs,
    ) {
        const {promise, resolve} = Promise.withResolvers<Result<IpcFeedback[K], string>>();
        const id = this.next.getAndIncrement();

        const timeout = configs?.timeout ?? 4000;
        const timer = timeout > 0 ? setTimeout(() => {
            resolve(Result.err(`Timeout for "${name}"`));
            this.tasks.delete(id);
        }, timeout) : undefined;

        const resolver = (result: Result<IpcFeedback[K], string>) => {
            clearTimeout(timer);
            resolve(result);
            this.tasks.delete(id);
        };

        const silent = configs?.silent ?? false;
        const options = configs?.transfer == null ? undefined : {transfer: configs.transfer};
        this.target.postMessage({
            ipc: IpcFlow.REQUEST,
            name,
            id,
            payload,
            silent,
        }, options);

        if (silent) resolver(Result.ok(null!));
        else this.tasks.set(id, resolver);
        return promise;
    }

    public handleEvent(event: MessageEvent): void {
        const response = event.data as IpcResponse;
        if (response.ipc !== IpcFlow.RESPONSE) return;

        const handler = this.tasks.get(response.id);
        if (!handler) return;

        if (response.err) handler(Result.err(response.err));
        else handler(Result.ok(response.payload));
    }
}

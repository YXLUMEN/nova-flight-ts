import type {ConnectionContext} from "../client/network/ConnectionContext.ts";
import type {Consumer} from "../type/types.ts";
import type {StartServer} from "../type/startup.ts";
import {Main2WorkerType, Worker2MainType} from "./WorkerMsgType.ts";
import {Log} from "../utils/Log.ts";
import {TranslatableText} from "../i18n/TranslatableText.ts";
import {IpcResponser} from "./itc/IpcResponser.ts";
import {RegistryResponses} from "./itc/RegistryResponses.ts";

export class ServerWorker {
    private readonly worker: Worker;
    private readonly responser: IpcResponser;

    private pendingStop: Promise<any> | null = null;
    private state: WorkerState = WorkerState.UNINITIALIZED;

    public constructor(worker: Worker) {
        this.worker = worker;
        this.responser = new IpcResponser(worker);
    }

    public start(ctx: ConnectionContext, connectToServer: Consumer<void>, startUp: StartServer) {
        if (!this.changeState(WorkerState.SPAWNING)) return;

        const worker = this.worker;
        const client = ctx.client;
        const stopWorld = ctx.stop;
        client.recordManager.setWorker(worker);

        RegistryResponses.registry(this.responser);

        worker.onmessage = event => {
            const w2m = event.data.w2m as Worker2MainType;
            if (w2m === undefined) return;

            switch (w2m) {
                case Worker2MainType.WORKER_READY: {
                    if (!this.changeState(WorkerState.READY)) return;
                    worker.postMessage({
                        m2w: Main2WorkerType.START_SERVER,
                        payload: startUp
                    }, {transfer: [startUp.key]});
                    startUp = null!;
                    return;
                }
                case Worker2MainType.SERVER_START : {
                    if (!this.changeState(WorkerState.RUNNING)) return;
                    connectToServer();
                    connectToServer = null!; // release closure
                    client.recordManager.setWorker(null);
                    return;
                }
                case Worker2MainType.SERVER_STOP: {
                    if (this.state >= WorkerState.STOPPING) return;
                    stopWorld();
                    return;
                }
                case Worker2MainType.SERVER_SHUTDOWN: {
                    // terminate when server not fully start
                    if (!this.changeState(WorkerState.SHUTDOWN)) return;
                    client.leaveAndShow(`Server shutdown unexpectedly.\n${event.data.reason}`);
                    worker.terminate();
                    return;
                }
                case Worker2MainType.SAVED: {
                    client.clientCommandManager.addPlainMessage(TranslatableText.of('game.saved').asString());
                    return;
                }
            }
        };

        worker.onerror = event => {
            const err = event.error;
            const msg = Error.isError(err) ?
                `[Server Thread] Crash ${err.name}:${err.message} because ${err.cause} at\n ${err.stack}` :
                `[Server Thread] Crash ${event.type} because ${event.message}`;

            Log.error(err);
            client.leaveAndShow(msg);
        };
    }

    public halt(): Promise<any> {
        // preparing the worker, terminate it.
        if (this.state <= WorkerState.SPAWNING) {
            this.changeState(WorkerState.SHUTDOWN);
            this.worker.terminate();
            return Promise.resolve();
        }

        if (!this.changeState(WorkerState.STOPPING)) {
            return this.pendingStop ? this.pendingStop : Promise.resolve();
        }

        const worker = this.worker;
        const {promise, resolve} = Promise.withResolvers<any>();
        this.pendingStop = promise;

        const settle = (reason?: any) => {
            this.changeState(WorkerState.SHUTDOWN);
            clearTimeout(shutTimeout);
            worker.terminate();
            worker.onmessage = null;
            worker.onerror = null;
            void this.responser.dispose();
            resolve(reason);
        };

        const shutTimeout = setTimeout(() => {
            Log.warn('[Client] Waiting worker terminate timeout');
            settle();
        }, 8000);

        worker.onmessage = event => {
            if (event.data.w2m === Worker2MainType.SERVER_SHUTDOWN) settle(event.data.reason);
        };

        worker.postMessage({m2w: Main2WorkerType.STOP_SERVER});
        return promise;
    }

    public post(message: any, transfer?: StructuredSerializeOptions): void {
        this.worker.postMessage(message, transfer);
    }

    public addEventListener<K extends keyof WorkerEventMap>(
        type: K,
        listener: (this: Worker, ev: WorkerEventMap[K]) => any,
        options?: boolean | AddEventListenerOptions
    ): void {
        this.worker.addEventListener(type, listener, options);
    }

    public removeEventListener<K extends keyof WorkerEventMap>(
        type: K,
        listener: (this: Worker, ev: WorkerEventMap[K]) => any,
        options?: boolean | EventListenerOptions
    ): void {
        this.worker.removeEventListener(type, listener, options);
    }

    private changeState(state: WorkerState): boolean {
        if (state <= this.state) return false;
        this.state = state;
        return true;
    }
}

const enum WorkerState {
    UNINITIALIZED,
    SPAWNING,
    READY,
    RUNNING,
    STOPPING,
    SHUTDOWN,
}
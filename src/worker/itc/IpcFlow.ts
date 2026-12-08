export const enum IpcFlow {
    REQUEST,
    RESPONSE,
}

export interface RequestConfigs {
    // resolve immediately without feedback.
    silent?: boolean;
    // set -1 to disable.
    timeout?: number;
    transfer?: Transferable[];
}

export interface IpcRequest {
    ipc: IpcFlow.REQUEST;
    name: string;
    id: number;
    payload: any;
    silent: boolean;
}

export interface IpcResponse {
    ipc: IpcFlow.RESPONSE;
    id: number;
    payload: any;
    err?: string;
}

import type {IpcResponser} from "./IpcResponser.ts";

export type IpcExecutor<T, U> = (payload: T, responser: IpcResponser) => Promise<IpcResult<U> | null>;

export interface IpcResult<T> {
    payload: T;
    transfer?: Transferable[];
}

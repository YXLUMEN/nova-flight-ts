import type {
    IpcConfirm,
    IpcExist,
    IpcFetch,
    IpcLog,
    IpcMessage,
    IpcMkdir,
    IpcReadFile,
    IpcStream,
    IpcWriteFile
} from "./IpcRecords.ts";

interface IpcDefs {
    read_file: Def<IpcReadFile, ArrayBuffer>;
    write_file: Def<IpcWriteFile, null>;
    mkdir: Def<IpcMkdir, null>;
    exist: Def<IpcExist, boolean>;
    fetch: Def<IpcFetch, ArrayBuffer | null>;
    stream: Def<IpcStream, ReadableStream<Uint8Array<ArrayBuffer>>>;
    log: Def<IpcLog, never>;
    message: Def<IpcMessage, never>;
    confirm: Def<IpcConfirm, boolean>;
}

type Def<T, U> = { input: T, output: U };

export type IpcTypes = { [K in keyof IpcDefs]: IpcDefs[K]['input'] };
export type IpcFeedback = { [K in keyof IpcDefs]: IpcDefs[K]['output'] };

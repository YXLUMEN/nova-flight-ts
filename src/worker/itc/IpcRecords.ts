import type {BaseDirectory} from "@tauri-apps/api/path";
import type {MkdirOptions, WriteFileOptions} from "@tauri-apps/plugin-fs";
import type {LogLevel} from "@tauri-apps/plugin-log";
import type {ConfirmDialogOptions, MessageDialogOptions} from "@tauri-apps/plugin-dialog";

export interface IpcReadFile {
    path: string,
    baseDir: BaseDirectory;
}

export interface IpcWriteFile {
    path: string,
    data: ArrayBuffer;
    baseDir: BaseDirectory;
    options?: WriteFileOptions;
}

export interface IpcMkdir {
    path: string,
    baseDir: BaseDirectory;
    options?: MkdirOptions,
}

export interface IpcExist {
    path: string;
    baseDir: BaseDirectory;
}

export interface IpcFetch {
    url: string;
    init?: RequestInit;
}

export interface IpcStream {
    path: string | URL;
    baseDir: BaseDirectory;
    bufferSize?: number;
}

export interface IpcLog {
    level: LogLevel;
    message: string;
}

export interface IpcMessage {
    message: string;
    options?: string | MessageDialogOptions | undefined;
}

export interface IpcConfirm {
    message: string;
    options?: string | ConfirmDialogOptions;
}
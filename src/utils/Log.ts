import {message, type MessageDialogOptions} from "@tauri-apps/plugin-dialog";
import {writeLog} from "../client/ipc/integrated_server.ts";
import {isClient} from "../configs/RuntimeConfig.ts";
import {workerIPC} from "../worker/itc/WorkerRequest.ts";
import {LogLevel} from "@tauri-apps/plugin-log";

export class Log {
    public static info(msg: any) {
        console.log(msg);
        if (isClient) {
            return writeLog(LogLevel.Info, String(msg));
        }

        void workerIPC.require('log', {
            level: LogLevel.Info,
            message: String(msg),
        }, {silent: true});
    }

    public static warn(msg: any) {
        console.warn(msg);
        if (isClient) {
            return writeLog(LogLevel.Warn, String(msg));
        }

        void workerIPC.require('log', {
            level: LogLevel.Warn,
            message: String(msg),
        }, {silent: true});
    }

    public static error(msg: any) {
        console.error(msg);
        if (isClient) {
            return writeLog(LogLevel.Error, String(msg));
        }

        void workerIPC.require('log', {
            level: LogLevel.Error,
            message: String(msg),
        }, {silent: true});
    }

    public static message(msg: string, options?: string | MessageDialogOptions) {
        if (isClient) {
            return message(msg, options);
        }

        void workerIPC.require('message', {
            message: msg,
            options,
        }, {silent: true});
    }
}
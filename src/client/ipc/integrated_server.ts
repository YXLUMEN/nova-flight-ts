import {invoke} from "@tauri-apps/api/core";
import {LogLevel} from '@tauri-apps/plugin-log'
import {Result} from "../../utils/Result.ts";

export async function startServer(port: number): Promise<Result<ArrayBuffer, Error>> {
    try {
        const array = await invoke<number[]>('start_server', {port});
        if (!Array.isArray(array)) {
            return Result.err(new TypeError('Key must be an number array'));
        }

        const buffer = new Uint8Array(array).buffer;
        return Result.ok(buffer);
    } catch (err) {
        return Result.err(Result.mapErr(err));
    }
}

export function stopServer(): Promise<boolean> {
    return invoke('stop_server');
}

export function openOnLan(open: boolean) {
    return invoke('open_on_lan', {open});
}

export function isOpen() {
    return invoke('is_open');
}

export async function writeLog(level: LogLevel, message: string): Promise<void> {
    try {
        await invoke('plugin:log|log', {level, message});
    } catch (e) {
        console.error(message, e);
    }
}
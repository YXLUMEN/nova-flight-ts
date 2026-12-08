import type {OptionStorage} from "../../database/settings/OptionStorage.ts";
import {workerIPC} from "../../worker/itc/WorkerRequest.ts";
import {Log} from "../../utils/Log.ts";
import {BaseDirectory} from "@tauri-apps/api/path";

export class ServerOptionStorage implements OptionStorage {
    private readonly path: string;

    public constructor(path: string) {
        this.path = path;
    }

    public async load(): Promise<string | null> {
        try {
            const result = await workerIPC.require('read_file', {
                path: this.path,
                baseDir: BaseDirectory.AppLocalData,
            });

            const buffer = result.unwrap();
            if (!buffer) return null;
            return new TextDecoder('utf-8', {fatal: true}).decode(buffer);
        } catch (err) {
            Log.error(err);
            return null;
        }
    }

    public async save(json: string): Promise<void> {
        const buffer = new TextEncoder().encode(json).buffer;
        await workerIPC.require('write_file', {
            path: this.path,
            data: buffer,
            baseDir: BaseDirectory.AppLocalData,
            options: {create: true},
        }, {transfer: [buffer], silent: true});
    }
}
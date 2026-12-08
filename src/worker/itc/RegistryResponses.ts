import type {IpcResponser} from "./IpcResponser.ts";
import {exists, mkdir, open, readFile, remove, rename, writeFile} from "@tauri-apps/plugin-fs";
import {shortUUID} from "../../utils/math/math.ts";
import {writeLog} from "../../client/ipc/integrated_server.ts";
import {confirm, message} from "@tauri-apps/plugin-dialog";
import {Log} from "../../utils/Log.ts";

export class RegistryResponses {
    public static registry(responser: IpcResponser) {
        const none = {payload: null};

        responser.registry('read_file', async payload => {
            const buffer = (await readFile(payload.path, {baseDir: payload.baseDir})).buffer;
            return {payload: buffer, transfer: [buffer]};
        });

        responser.registry('write_file', async payload => {
            const path = payload.path;
            const temp = `${path}.${shortUUID(8)}-temp`;
            const baseDir = payload.baseDir;

            try {
                await writeFile(temp, new Uint8Array(payload.data), {...payload.options, baseDir});
                await rename(temp, path, {oldPathBaseDir: baseDir, newPathBaseDir: baseDir});
            } catch (err) {
                await Log.error(`Fail to write file:\n  ${err}`);
                await remove(temp)
                    .catch(err => Log.error(`Error occur when remove temp file. Cause by:\n  ${err}`));
            }
            return none;
        });

        responser.registry('mkdir', async payload => {
            await mkdir(payload.path, {...payload.options, baseDir: payload.baseDir});
            return none;
        });

        responser.registry('exist', async payload => {
            const result = await exists(payload.path, {baseDir: payload.baseDir});
            return {payload: result};
        });

        responser.registry('fetch', async payload => {
            const resp = await fetch(payload.url, payload.init);
            if (!resp.ok) return none;

            const buffer = await resp.arrayBuffer();
            return {payload: buffer, transfer: [buffer]};
        });

        responser.registry('stream', async (payload, responser) => {
            const handle = await open(payload.path, {baseDir: payload.baseDir, read: true});

            let clear = false;
            const done = async () => {
                console.log('done', clear);
                if (clear) return;
                clear = true;
                await handle.close();
                disposer();
            };

            const disposer = responser.onDispose(done);
            const size = payload.bufferSize ?? 10240;

            const stream = new ReadableStream({
                async pull(controller) {
                    const buffer = new Uint8Array(size);
                    try {
                        const read = await handle.read(buffer);
                        if (read === null || read === 0) {
                            controller.close();
                            await done();
                            return;
                        }

                        controller.enqueue(buffer.subarray(0, read));
                    } catch (err) {
                        controller.error(err);
                        await done();
                    }
                },
                async cancel() {
                    await done();
                }
            });

            return {payload: stream, transfer: [stream]};
        });

        responser.registry('log', payload => {
            void writeLog(payload.level, payload.message);
            return null!;
        });

        responser.registry('message', payload => {
            void message(payload.message, payload.options);
            return null!;
        });

        responser.registry('confirm', async payload => {
            const result = await confirm(payload.message, payload.options);
            return {payload: result};
        });
    }
}
import {Window} from "@tauri-apps/api/window";
import {invoke} from "@tauri-apps/api/core";
import {isDev} from "./configs/RuntimeConfig.ts";
import {Protocols} from "./network/protocol/Protocols.ts";
import {PageSplicer} from "./client/page/PageSplicer.ts";
import {Settings} from "./client/settings/Settings.ts";
import {ClientStartup} from "./client/ClientStartup.ts";
import {Log} from "./utils/Log.ts";

export const app = new Window('main');

export async function run() {
    const close = await app.once('save_before_close', () => {
        invoke('confirm_save_done');
    });

    let ctrl = new AbortController();
    preventEvents(ctrl.signal);

    let pages = new PageSplicer({
        basePath: 'pages',
        concurrency: 16,
        fetchTimeout: 1000,
        maxRetries: 2,
        deferTimeoutBase: 600,
    });
    await pages.bootstrap(document.body);
    pages = null!;

    Protocols.settle();

    try {
        let startup = new ClientStartup(Protocols.VERSION);
        await startup.load();
        const client = startup.buildClient();
        ctrl.abort();

        startup = null!;
        ctrl = null!;

        close();
        await app.once('save_before_close', async () => {
            const mapErr = (e: any) => {
                console.error(e);
                return Log.error(`[App] Failed to save data when closing app, cause by:\n  ${e}`);
            };

            await client.saveAll().catch(mapErr);
            await Settings.OPTIONS.flush().catch(mapErr);
            await invoke('confirm_save_done');
        });

        await client.startClient();
        await app.close();
    } catch (err) {
        let msg: string;
        if (Error.isError(err)) {
            msg = `Error while starting client: ${err.message} at\n ${err.stack}\n by ${err.cause}`;
        } else {
            msg = `Error while starting client: ${err}`;
        }
        await Log.error(msg);

        if (isDev) return;

        await Log.message(msg, {kind: 'error', title: 'app error'});
        await app.close();
    }
}

function preventEvents(signal: AbortSignal) {
    window.oncontextmenu = event => event.preventDefault();

    window.addEventListener('keydown', event => {
        event.preventDefault();
        event.stopImmediatePropagation();
    }, {signal});

    window.addEventListener('beforeunload', event => {
        event.preventDefault();
    }, {signal});
}
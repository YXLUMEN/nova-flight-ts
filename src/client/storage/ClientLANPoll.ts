import type {Consumer} from "../../type/types.ts";
import {isLanSniffing, type LanServer, listLanServers, startLanSniff, stopLanSniff} from "../ipc/lan_discovery.ts";
import {Log} from "../../utils/Log.ts";

const LAN_POLL_MS = 1000;
const LAN_STALE_MS = 5000;

export class ClientLANPoll {
    private lanTimer: ReturnType<typeof setInterval> | undefined;

    public async loadLANRooms() {
        await this.scan();

        const rooms = await listLanServers();
        const now = Temporal.Now.instant().epochMilliseconds;
        const available = []
        for (const room of rooms) {
            if (now - room.last_seen_ms > LAN_STALE_MS) continue;
            available.push(room);
        }

        return available;
    }

    public async startPoll(consumer: Consumer<Iterable<LanServer>>) {
        await this.stop();
        this.lanTimer = setInterval(() => this.loadLANRooms().then(consumer), LAN_POLL_MS);
    }

    private async scan() {
        try {
            const scanning = await isLanSniffing();
            if (scanning) return;
            await startLanSniff();
        } catch (err) {
            Log.warn(`[Client] Fail to open scanner:\n  ${err}`);
        }
    }

    public async stop() {
        clearInterval(this.lanTimer);
        this.lanTimer = undefined;

        const running = await isLanSniffing();
        const success = await stopLanSniff();
        const msg = running ? success ? 'Success' : 'Fail' : 'Inactive';
        console.log('[Client] MultiGame stop sniffing', msg);
    }
}
import {ClientStorage} from "./ClientStorage.ts";
import {Result} from "../../utils/Result.ts";

/**
 * 服务端身份的信任记录（TOFU，按地址建表）。
 *
 * 目前没有稳定的 serverId 进来，只能用地址当键；因此房主换 IP 会被当成新服务器，
 */
export class TrustedServer {
    public static async check(addr: string, fingerprint: string): Promise<Result<TrustStatus, Error>> {
        const db = ClientStorage.DB;
        const now = Temporal.Now.instant().epochMilliseconds;
        const foundResult = await db.get<TrustRecord>('server_trust', addr);
        if (foundResult.isErr()) return Result.err(foundResult.unwrapErr());

        const found = foundResult.unwrap();
        if (!found) {
            const record = {addr, fingerprint, firstSeen: now, lastSeen: now};
            const result = await db.add('server_trust', record);
            return result.and(Result.ok(TrustStatus.NEW))
        }

        if (found.fingerprint !== fingerprint) {
            return Result.ok(TrustStatus.CHANGED);
        }

        const result = await db.update('server_trust', {...found, lastSeen: now});
        return result.and(Result.ok(TrustStatus.KNOWN));
    }

    public static trust(addr: string, fingerprint: string) {
        const now = Temporal.Now.instant().epochMilliseconds;
        const record = {addr, fingerprint, firstSeen: now, lastSeen: now};
        return ClientStorage.DB.add('server_trust', record);
    }
}

export interface TrustRecord {
    addr: string;
    fingerprint: string;
    firstSeen: number;
    lastSeen: number;
}

export const enum TrustStatus {
    NEW,
    KNOWN,
    CHANGED,
}
import type {UUID} from "../../type/types.ts";
import {ClientStorage} from "./ClientStorage.ts";
import {Result} from "../../utils/Result.ts";
import {constantTimeEqual} from "../../utils/collection/equal.ts";

/**
 * 服务端身份的信任记录（TOFU）.
 *
 * 以 `serverId` 为主键：房主换 IP / 换端口 / 换中继, 玩家的信任都跟着走.
 * 另有一张 `addr → serverId` 的目录, 用来发现"这个地址现在换了主人"——
 * 这是地址被 DHCP 重新分配、或者玩家用了过期连接串时最危险的场景.
 */
export class TrustedServer {
    public static async check(addr: string, identity: Uint8Array<ArrayBuffer>, serverId: UUID): Promise<Result<TrustStatus, Error>> {
        const db = ClientStorage.DB;

        const known = await db.get<TrustRecord>('server_trust', serverId);
        if (known.isErr()) return Result.err(known.unwrapErr());

        const record = known.unwrap();
        if (record) {
            if (!constantTimeEqual(record.identity, identity)) {
                return Result.ok(TrustStatus.CHANGED);
            }

            // 只有地址归属发生变化时才写
            const mapped = await db.get<AddrRecord>('server_addr', addr);
            if (mapped.isErr()) return Result.err(mapped.unwrapErr());

            const owner = mapped.unwrap();
            if (!owner || owner.serverId !== serverId) {
                const result = await db.update<AddrRecord>('server_addr', {addr, serverId});
                if (result.isErr()) return Result.err(result.unwrapErr());
            }

            return Result.ok(TrustStatus.KNOWN);
        }

        // 没见过这个 serverId. 如果这个地址以前属于别的服务器, 就不能静默接受. 
        const taken = await db.get<AddrRecord>('server_addr', addr);
        if (taken.isErr()) return Result.err(taken.unwrapErr());

        const owner = taken.unwrap();
        if (owner && owner.serverId !== serverId) {
            return Result.ok(TrustStatus.CHANGED);
        }

        const instance = await db.init();
        const tx = instance.transaction(['server_trust', 'server_addr'], 'readwrite');
        const {promise, resolve} = Promise.withResolvers<Result<TrustStatus, Error>>();

        tx.objectStore('server_trust').put({serverId, identity} satisfies TrustRecord);
        tx.objectStore('server_addr').put({addr, serverId} satisfies AddrRecord);

        tx.oncomplete = () => resolve(Result.ok(TrustStatus.NEW));
        tx.onerror = () => resolve(Result.err(Result.mapErr(tx.error)));
        return promise;
    }

    /** 玩家确认接受新身份后调用.  */
    public static async trust(addr: string, identity: Uint8Array<ArrayBuffer>, serverId: UUID): Promise<Result<void, Error>> {
        const instance = await ClientStorage.DB.init();
        const tx = instance.transaction(['server_trust', 'server_addr'], 'readwrite');
        const {promise, resolve} = Promise.withResolvers<Result<void, Error>>();

        tx.objectStore('server_trust').put({serverId, identity} satisfies TrustRecord);
        // 地址映射可能属于上一个主人, 这里直接覆盖
        tx.objectStore('server_addr').put({addr, serverId} satisfies AddrRecord);

        tx.oncomplete = () => resolve(Result.ok(undefined));
        tx.onerror = () => resolve(Result.err(Result.mapErr(tx.error)));
        return promise;
    }
}

interface TrustRecord {
    serverId: UUID;
    // SPKI 编码
    identity: Uint8Array<ArrayBuffer>;
}

interface AddrRecord {
    addr: string;
    serverId: UUID;
}

export const enum TrustStatus {
    NEW,
    KNOWN,
    CHANGED,
}

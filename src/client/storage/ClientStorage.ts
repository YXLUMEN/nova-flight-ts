import {IndexedDBHelper} from "../../database/IndexedDBHelper.ts";

export class ClientStorage {
    public static DB = new IndexedDBHelper('nova-flight-client', 9, [
        {
            // serverId 为主键,换 IP 不影响信任
            name: 'server_trust',
            keyPath: 'serverId',
        },
        {
            // 地址-服务器 的目录,用来发现"同一地址换了主人"
            name: 'server_addr',
            keyPath: 'addr',
            indexes: [{name: 'server', keyPath: 'serverId'}]
        },
        {
            name: 'server_addr_list',
            keyPath: 'id',
            autoIncrement: true,
            indexes: [
                {name: 'addr_name', keyPath: ['addr', 'name']},
            ]
        },
        {
            name: 'user_options',
            keyPath: 'id',
        },
        {
            name: 'statistics',
            keyPath: 'item',
        },
        {
            name: 'account',
            keyPath: 'uuid',
        },
        {
            name: 'command_history',
            keyPath: 'id'
        }
    ]);

    public static async deleteServer(addr: string, name: string): Promise<void> {
        const db = await this.DB.init();

        const tx = db.transaction('server_addr_list', 'readwrite');
        const store = tx.objectStore('server_addr_list');
        const index = store.index('addr_name');

        const range = IDBKeyRange.only([addr, name]);
        const request = index.openCursor(range);

        request.onsuccess = () => {
            const cursor = request.result;
            if (cursor) {
                cursor.delete();
                cursor.continue();
            }
        };
    }
}
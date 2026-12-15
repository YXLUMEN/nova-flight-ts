import type {Consumer} from "../../type/types.ts";
import type {LanServer} from "../ipc/lan_discovery.ts";
import {as, assert, bindFrom} from "../../utils/dom_util.ts";
import {empty} from "../../utils/util.ts";
import {appEvent} from "../../event/EventBus.ts";
import {ClientStorage} from "./ClientStorage.ts";
import {PageSection} from "../page/PageSection.ts";
import {TranslatableText} from "../../i18n/TranslatableText.ts";
import {Log} from "../../utils/Log.ts";
import {ClientLANPoll} from "./ClientLANPoll.ts";

export class ClientMultiGameManger extends PageSection {
    private readonly serverList: HTMLElement;
    private readonly addrInput: HTMLInputElement;
    private readonly connectBtn: HTMLElement;
    private readonly cancelBtn: HTMLElement;

    private readonly LAN: ClientLANPoll;

    private commit: Consumer<string | null> = empty;
    private lanHint: HTMLDivElement | null = null;

    public constructor() {
        super('multi-game');

        this.closeOnEscape = true;

        this.serverList = assert(this.root, '.server-list');
        this.addrInput = as(this.root, '#server-address', HTMLInputElement);
        this.connectBtn = assert(this.root, '.confirm-btn');
        this.cancelBtn = assert(this.root, '.cancel-btn');

        const bind = bindFrom(this.root);
        appEvent.on('ui:lang', () => bind.refresh());
        bind.refresh();

        this.LAN = new ClientLANPoll();
        this.loadDB().catch(Log.error);
    }

    protected override onClosed() {
        this.commit(null);
        this.commit = empty;
    }

    public getServerAddress(): Promise<string | null> {
        const manager = this.manager;
        if (!manager) return Promise.resolve(null);

        this.commit(null);
        void this.startLANPolling();

        const {promise, resolve} = Promise.withResolvers<string | null>();
        const ctrl = new AbortController();
        const signal = ctrl.signal;
        let release: Consumer<void> = empty;

        const commit = (result: string | null) => {
            resolve(result);
            ctrl.abort();
            release();
            release = empty;
            this.commit = empty;
            this.close();
        };
        this.commit = commit;

        this.addrInput.addEventListener('focus', () => {
            release();
            release = manager.input.requireInput();
        }, {signal});

        this.addrInput.addEventListener('blur', () => {
            release();
            release = empty;
        }, {signal});

        this.connectBtn.addEventListener('click', async () => {
            const addr = this.addrInput.value.trim();
            if (addr.length === 0) return;

            const select = this.createServerSelect(addr, '服务器');
            const id = select.getAttribute('data-id')!;

            const exist = this.serverList.querySelector(`[data-id="${id}"]`);
            if (!exist) {
                const [_, addr, name] = id.split('-');
                this.serverList.appendChild(select);
                await ClientStorage.DB.add('server_addr_list', {addr, name});
            }

            commit(addr);
        }, {signal});

        this.cancelBtn.addEventListener('click', () => {
            commit(null);
            this.close();
        }, {signal});

        this.serverList.addEventListener('click', event => {
            const target = event.target;
            if (target instanceof HTMLElement && target.className === 'server-select') {
                const id = target.getAttribute('data-id');
                if (!id) {
                    this.addrInput.value = '<empty>';
                    return;
                }

                const [_, addr, _name] = id.split('-');
                this.addrInput.value = addr;
            }
        }, {signal});

        this.serverList.addEventListener('auxclick', event => {
            const target = event.target;
            if (target instanceof HTMLElement &&
                target.className === 'server-select' &&
                target.hasAttribute('data-id')
            ) {
                const id = target.getAttribute('data-id')!;
                const [_, addr, name] = id.split('-');
                target.remove();
                void ClientStorage.deleteServer(addr, name);
            }
        }, {signal});

        promise.finally(() => this.stopLANPolling());

        return promise;
    }

    private async loadDB() {
        const result = await ClientStorage.DB.getAll<ServerSelect>('server_addr_list');
        if (result.isErr()) {
            Log.error(result);
            return;
        }

        const list = result.unwrap();
        const frag = document.createDocumentFragment();
        for (const item of list) {
            const element = this.createServerSelect(item.addr, item.name);
            frag.appendChild(element);
        }

        this.serverList.appendChild(frag);
    }

    private async startLANPolling() {
        this.showSearchHint();
        await this.LAN.startPoll(this.renderRooms.bind(this));
    }

    private async stopLANPolling() {
        await this.LAN.stop();

        this.lanHint?.remove();
        this.lanHint = null;
        this.serverList.querySelectorAll<HTMLDivElement>('[data-lan="true"]')
            .forEach(el => el.remove());
    }

    private renderRooms(rooms: Iterable<LanServer>) {
        const frag = document.createDocumentFragment();
        for (const room of rooms) {
            const element = this.createServerSelect(room.addr, room.name);
            element.setAttribute('data-lan', '');
            frag.appendChild(element);
        }

        this.serverList.querySelectorAll<HTMLDivElement>('[data-lan]')
            .forEach(el => el.remove());
        this.serverList.insertBefore(frag, this.lanHint);
    }

    private showSearchHint() {
        if (this.lanHint) return;

        this.lanHint = document.createElement('div');
        this.lanHint.classList.add('server-list-hint');
        this.lanHint.textContent = TranslatableText.of('multiplayer.hint').toString();
        this.serverList.appendChild(this.lanHint);
    }

    private createServerSelect(addr: string, name: string): HTMLDivElement {
        const select = document.createElement('div');
        select.classList.add('server-select');

        const nameSpan = document.createElement('span');
        nameSpan.classList.add('name');
        nameSpan.textContent = name;

        const addrSpan = document.createElement('span');
        addrSpan.classList.add('addr');
        addrSpan.textContent = addr;

        select.append(nameSpan, addrSpan);
        select.setAttribute('data-id', `server-${addr}-${name}`);

        return select;
    }
}

interface ServerSelect {
    addr: string;
    name: string;
}

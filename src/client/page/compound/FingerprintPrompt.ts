import type {Consumer} from "../../../type/types.ts";
import {assert, bindFrom, closest, dataAction} from "../../../utils/render/dom_util.ts";
import {empty} from "../../../utils/util.ts";
import {fromKey} from "../types.ts";
import {formatFingerprint} from "../../../network/crypto/IdentityAuth.ts";
import {PageSection} from "../PageSection.ts";
import {TrustStatus} from "../../storage/TrustedServer.ts";

export class FingerprintPrompt extends PageSection implements EventListenerObject {
    private readonly title: HTMLElement;
    private readonly address: HTMLElement;
    private readonly description: HTMLElement;
    private readonly currentValue: HTMLElement;
    private readonly rejectButton: HTMLElement;

    private settled = true;
    private resolve: Consumer<boolean> = empty;
    private releaseInput: Consumer<void> = empty;

    public constructor() {
        super('fingerprint-prompt', false);
        this.closeOnEscape = true;

        bindFrom(this.root).refresh();

        this.title = assert(this.root, '.title');
        this.address = assert(this.root, '.fp-addr');
        this.description = assert(this.root, '.fp-desc');
        this.currentValue = assert(this.root, '.fp-current .fp-value');
        this.rejectButton = assert(this.root, '[data-action="reject"]');
    }

    public ask(mode: TrustStatus, address: string, fingerprint: string): Promise<boolean> {
        if (!this.manager) return Promise.resolve(false);
        this.fill(mode, address, fingerprint);

        const {promise, resolve} = Promise.withResolvers<boolean>();
        this.settled = false;
        this.resolve = resolve;
        this.releaseInput = this.manager.input.requireInput();
        return promise;
    }

    public handleEvent(event: Event): void {
        if (event.type !== 'click') return;

        const button = closest(event.target, '.c-button');
        const action = dataAction(button);
        if (action === 'trust') {
            this.finish(true);
        } else if (action === 'reject') {
            this.finish(false);
        }
    }

    protected override onOpened(): void {
        this.root.removeEventListener('click', this);
        this.root.addEventListener('click', this);
    }

    protected override onClosed(): void {
        this.root.removeEventListener('click', this);

        // Esc、断线、被上层界面关闭: 都视为拒绝,避免 Promise 永远挂起
        if (!this.settled) {
            this.settled = true;
            this.resolve(false);
        }

        this.releaseInput();
        this.releaseInput = empty;
        this.resolve = empty;

        this.address.textContent = '';
        this.currentValue.textContent = '';
    }

    public override focus(): void {
        // 默认焦点放在拒绝上, 避免回车误信任
        this.rejectButton.focus();
    }

    private finish(trusted: boolean): void {
        if (this.settled) return;

        this.settled = true;
        this.resolve(trusted);
        this.close();
    }

    private fill(mode: TrustStatus, address: string, fingerprint: string): void {
        const isNew = mode === TrustStatus.NEW;

        this.title.textContent = fromKey(isNew ? 'network.sign.new.title' : 'network.sign.unmatch.title');
        this.description.textContent = fromKey(isNew ? 'network.sign.new.desc' : 'network.sign.unmatch.desc');
        this.address.textContent = address;
        this.currentValue.textContent = formatFingerprint(fingerprint);
    }
}

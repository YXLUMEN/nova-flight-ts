import type {ServerAllowConfigS2CPacket} from "../../../network/packet/negotiate/ServerAllowConfigS2CPacket.ts";
import type {PubKeyS2CPacket} from "../../../network/packet/negotiate/PubKeyS2CPacket.ts";
import type {GroupKeyS2CPacket} from "../../../network/packet/negotiate/GroupKeyS2CPacket.ts";
import type {NovaFlightClient} from "../../NovaFlightClient.ts";
import type {ClientConnection} from "../ClientConnection.ts";
import type {Payload} from "../../../network/Payload.ts";
import type {UUID} from "../../../type/types.ts";
import type {ServerSignS2CPacket} from "../../../network/packet/negotiate/ServerSignS2CPacket.ts";
import {unwrapKey} from "../../../network/crypto/GCMHelper.ts";
import {fingerprintHex, IdentityAuth} from "../../../network/crypto/IdentityAuth.ts";
import {GCMDecryptImpl} from "../../../network/crypto/GCMDecrypt.ts";
import {GCMScope} from "../../../network/crypto/GCMScope.ts";
import {ClientCommonHandler} from "./ClientCommonHandler.ts";
import {ConnectionState} from "../../../network/ConnectionState.ts";
import {TrustedServer, TrustStatus} from "../../storage/TrustedServer.ts";
import {TranslatableText} from "../../../i18n/TranslatableText.ts";
import {Log} from "../../../utils/Log.ts";
import {PubKeyC2SPacket} from "../../../network/packet/negotiate/PubKeyC2SPacket.ts";
import {ClientFinishNegC2SPacket} from "../../../network/packet/negotiate/ClientFinishNegC2SPacket.ts";
import {ClientConfigHandler} from "./ClientConfigHandler.ts";
import {ConfigProtocols} from "../../../network/protocol/ConfigProtocols.ts";
import {ClientEncryptChannel} from "../channel/ClientEncryptChannel.ts";
import {ClientStartConfigC2SPacket} from "../../../network/packet/negotiate/ClientStartConfigC2SPacket.ts";
import {NonceGenerator} from "../../../network/crypto/NonceGenerator.ts";
import {GCMSession} from "../../../network/crypto/GCMSession.ts";
import {ClientStorage} from "../../storage/ClientStorage.ts";
import {LoginC2SPacket} from "../../../network/packet/negotiate/LoginC2SPacket.ts";
import {NegotiateProtocols} from "../../../network/protocol/NegotiateProtocols.ts";
import {X25519KeyAgreement} from "../../../network/crypto/X25519KeyAgreement.ts";
import {FingerprintPrompt} from "../../page/compound/FingerprintPrompt.ts";

export class ClientNegotiateHandler extends ClientCommonHandler {
    private encryptChannel: ClientEncryptChannel | null = null;
    private session: GCMSession | null = null;
    private privateKey: CryptoKey | null = null;

    private auth: IdentityAuth | null = null;
    private authGate: Promise<boolean> = Promise.resolve(false);
    private activePrompt: FingerprintPrompt | null = null;

    public constructor(client: NovaFlightClient, connection: ClientConnection) {
        super(client, connection, ConnectionState.NEGOTIATION);
    }

    public override onDisconnected() {
        super.onDisconnected();
        this.activePrompt?.close();
        this.activePrompt = null;
    }

    public async onServerPubKey(packet: PubKeyS2CPacket) {
        if (this.encryptChannel) return;

        const agreement = new X25519KeyAgreement();
        await agreement.generate();

        const pubKey = await agreement.publicKey();
        const peer = await agreement.importPublicKey(packet.pubKey);
        const info = await X25519KeyAgreement.transcriptInfo(packet.pubKey, pubKey);
        const key = await agreement.deriveKey(
            peer,
            packet.salt,
            info,
            ['unwrapKey', 'encrypt', 'decrypt']
        );

        const nonce = new NonceGenerator(GCMScope.C_SESSION);
        this.session = new GCMSession(key, nonce);
        this.privateKey = key;
        this.auth = new IdentityAuth(packet.pubKey, pubKey, packet.salt);

        // current stage, send is immediately, will not use encrypt channel.
        this.send(new PubKeyC2SPacket(new Uint8Array(pubKey)));

        // bound protocol for new channel
        this.encryptChannel = new ClientEncryptChannel(this.client.getBus(), this.session);
        this.client.setChannel(this.encryptChannel);
        this.connection.setInbound(NegotiateProtocols.SERVER_BOUND, this);
        this.connection.setOutBound(NegotiateProtocols.CLIENT_BOUND);
    }

    public onServerSign(packet: ServerSignS2CPacket): void {
        // when requireLogin is false, server will pass group key.
        // onGroup must wait this promise, otherwise, it'll respond without confirming.
        if (this.activePrompt) return;
        this.authGate = this.authenticate(packet).catch(err => {
            Log.error(err);
            this.reject('network.client.internal');
            return false;
        });
    }

    private async authenticate(packet: ServerSignS2CPacket): Promise<boolean> {
        if (!this.auth) {
            this.reject('network.client.internal');
            return false;
        }

        const ok = await this.auth.verify(packet.serverId, packet.identity, packet.sig);
        if (!ok) {
            this.reject('network.sign.invalid_identity');
            return false;
        }

        const addr = this.connection.address.toString();
        const identity = packet.identity;
        const result = await TrustedServer.check(addr, identity, packet.serverId);
        if (result.isErr()) {
            Log.error(result.unwrapErr());
            this.reject('network.client.internal');
            return false;
        }

        // The document is issued only after the visa has been verified and a background check has been completed.
        const status = result.unwrap();
        if (status === TrustStatus.KNOWN) {
            console.log('[Client] It\'s a trusted server');
            if (packet.requireLogin) await this.sendLogin();
            return true;
        }

        // first connect or endpoint change.
        const prompt = new FingerprintPrompt();
        this.activePrompt = prompt;
        this.client.layer.gui.open(prompt);

        const accepted = await prompt.ask(
            status,
            addr,
            await fingerprintHex(identity),
        );
        if (!accepted) {
            this.reject('network.sign.rejected');
            return false;
        }

        const trusted = await TrustedServer.trust(addr, identity, packet.serverId);
        if (trusted.isErr()) {
            Log.error(trusted.unwrapErr());
            this.reject('network.client.internal');
            return false;
        }

        if (packet.requireLogin) await this.sendLogin();
        return true;
    }

    private async sendLogin(): Promise<void> {
        // only send before auth the server.
        const result = await ClientStorage.DB.get<KeyRecord>('account', this.client.clientId);
        const record = result.unwrap();
        if (record) {
            this.send(new LoginC2SPacket(record.key));
            return;
        }

        const newKey = crypto.getRandomValues(new Uint8Array(32));
        const insertResult = await ClientStorage.DB.add('account', {
            uuid: this.client.clientId,
            key: newKey,
        });
        insertResult.unwrap();
        this.send(new LoginC2SPacket(newKey));
    }

    public async onGroup(packet: GroupKeyS2CPacket) {
        // The group key should only appear in verified sessions
        if (!await this.authGate) {
            this.reject('network.sign.invalid_identity');
            return;
        }
        if (!this.privateKey || !this.encryptChannel) {
            this.reject('network.client.internal');
            console.error('Session did not init');
            return;
        }

        const groupKey = await unwrapKey(this.privateKey, packet.iv, packet.wrappered, ['decrypt']);
        this.encryptChannel.setGroupKey(new GCMDecryptImpl(groupKey));
        this.send(ClientFinishNegC2SPacket.INSTANCE);
    }

    public onAllowConfig(_: ServerAllowConfigS2CPacket) {
        this.send(ClientStartConfigC2SPacket.INSTANCE);

        if (this.encryptChannel && !this.encryptChannel.available()) {
            throw new Error('Negotiate fail');
        }

        const config = new ClientConfigHandler(this.client, this.connection);
        this.connection.setInbound(ConfigProtocols.SERVER_BOUND, config);
        this.connection.setOutBound(ConfigProtocols.CLIENT_BOUND);
    }

    public override accept(payload: Payload) {
        if (!payload.inTransition?.()) return;
        super.accept(payload);
    }

    private reject(reason: string): void {
        this.connection.disconnect();
        this.client.leaveAndShow(TranslatableText.of(reason));
    }
}

interface KeyRecord {
    readonly uuid: UUID;
    readonly key: Uint8Array<ArrayBuffer>;
}
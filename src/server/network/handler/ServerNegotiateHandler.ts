import type {NovaFlightServer} from "../../NovaFlightServer.ts";
import type {ServerConnection} from "../ServerConnection.ts";
import type {PubKeyC2SPacket} from "../../../network/packet/negotiate/PubKeyC2SPacket.ts";
import type {ClientStartConfigC2SPacket} from "../../../network/packet/negotiate/ClientStartConfigC2SPacket.ts";
import type {LoginC2SPacket} from "../../../network/packet/negotiate/LoginC2SPacket.ts";
import type {ServerIdentity} from "../../storage/ServerIdentity.ts";
import {wrapKey} from "../../../network/crypto/GCMHelper.ts";
import {authMessage} from "../../../network/crypto/IdentityAuth.ts";
import {GCMScope} from "../../../network/crypto/GCMScope.ts";
import {ServerCommonHandler} from "./ServerCommonHandler.ts";
import {ConnectionState} from "../../../network/ConnectionState.ts";
import {PubKeyS2CPacket} from "../../../network/packet/negotiate/PubKeyS2CPacket.ts";
import {GameProfile} from "../../entity/GameProfile.ts";
import {ServerConfigHandler} from "./ServerConfigHandler.ts";
import {ConfigProtocols} from "../../../network/protocol/ConfigProtocols.ts";
import {EncryptSessionChannel} from "../channel/EncryptSessionChannel.ts";
import {ServerAllowConfigS2CPacket} from "../../../network/packet/negotiate/ServerAllowConfigS2CPacket.ts";
import {ServerEncryptNetBus} from "../bus/ServerEncryptNetBus.ts";
import {NonceGenerator} from "../../../network/crypto/NonceGenerator.ts";
import {GCMSession} from "../../../network/crypto/GCMSession.ts";
import {LoginResult, PlayerLogin} from "../../storage/PlayerLogin.ts";
import {ServerStorage} from "../../storage/ServerStorage.ts";
import {GroupKeyS2CPacket} from "../../../network/packet/negotiate/GroupKeyS2CPacket.ts";
import {NegotiateProtocols} from "../../../network/protocol/NegotiateProtocols.ts";
import {ServerProperties} from "../../ServerProperties.ts";
import {ServerSignS2CPacket} from "../../../network/packet/negotiate/ServerSignS2CPacket.ts";
import {X25519KeyAgreement} from "../../../network/crypto/X25519KeyAgreement.ts";
import {IllegalStateError} from "../../../type/errors.ts";

const GEN_KEY_FAIL = 'network.disconnect.fail.session_key';
const INVALID_KEY: string = 'network.disconnect.login.invalid_key';
const UNMATCH_PASSKEY: string = 'network.disconnect.login.unmatch';

export class ServerNegotiateHandler extends ServerCommonHandler {
    private readonly profile: GameProfile;

    private readonly group: CryptoKey | null = null;
    private readonly agreement: X25519KeyAgreement | null = null;
    private readonly identity: ServerIdentity | null = null;

    private privateKey: CryptoKey | null = null;
    private session: GCMSession | null = null;
    private salt: Uint8Array<ArrayBuffer> | null = null;

    private state: NegotiateState = NegotiateState.EXPORT_PUB_KEY;

    public constructor(server: NovaFlightServer, connection: ServerConnection, profile: GameProfile) {
        super(server, connection);
        this.profile = profile;

        const bus = server.networkBus;
        if (bus instanceof ServerEncryptNetBus) {
            this.group = bus.getGroupKey();
            if (!this.group) throw new IllegalStateError('Encrypt bus without group key');
            this.agreement = new X25519KeyAgreement();
            this.identity = bus.identity;
        }
    }

    public override onDisconnected() {
        super.onDisconnected();
        this.state = NegotiateState.CANCEL;
    }

    public async startNegotiate() {
        if (this.isInvalid(NegotiateState.EXPORT_PUB_KEY)) return;
        this.state = NegotiateState.PENDING_EXPORT;

        if (!this.group || !this.agreement || !this.identity) {
            // credentials cannot be transported in plaintext
            this.state = NegotiateState.LOGIN;
            this.onClientFinishNegotiate();
            return;
        }

        await this.agreement.generate();
        const pubkey = await this.agreement.publicKey();
        this.salt = crypto.getRandomValues(new Uint8Array(PubKeyS2CPacket.SALT_LEN));

        this.state = NegotiateState.IMPORT_PEER;
        this.send(new PubKeyS2CPacket(new Uint8Array(pubkey), this.salt));
    }

    public async onClientPubKey(packet: PubKeyC2SPacket) {
        if (this.isInvalid(NegotiateState.IMPORT_PEER)) return;
        this.state = NegotiateState.PENDING_IMPORT;

        if (!this.group || !this.agreement || !this.identity) {
            this.disconnect(GEN_KEY_FAIL);
            return;
        }

        const pubkey = await this.agreement.publicKey();
        const peer = await this.agreement.importPublicKey(packet.pubKey);
        const info = await X25519KeyAgreement.transcriptInfo(pubkey, packet.pubKey);
        const key = await this.agreement.deriveKey(
            peer,
            this.salt!,
            info,
            ['wrapKey', 'encrypt', 'decrypt']
        );

        const nonce = new NonceGenerator(GCMScope.S_SESSION);
        this.privateKey = key;
        this.session = new GCMSession(key, nonce);

        // pass the state check, so assert is safe.
        // client change channel after send `PubKeyC2SPacket`
        const bus = this.server.networkBus as ServerEncryptNetBus;
        const channel = new EncryptSessionChannel(bus, this.session, this.connection.sid);
        this.connection.channelActive(channel);
        this.connection.setInbound(NegotiateProtocols.CLIENT_BOUND, this);
        this.connection.setOutBound(NegotiateProtocols.SERVER_BOUND);

        this.state = NegotiateState.SESSION_ENCRYPTED;
        console.log(`Channel "${this.connection.sid}" encrypted`, this.profile.toString());

        const owner = this.identity;
        if (!owner) {
            this.disconnect(ServerNegotiateHandler.INVALID_STATE);
            return;
        }

        // The client will send `LoginC2SPacket` only after the signature has been successfully verified.
        const requireLogin = ServerProperties.PLAYER_VERIFY.get();
        const serverId = owner.serverId();
        const identity = owner.publicKey();
        const sig = await owner.sign(authMessage(serverId, pubkey, packet.pubKey, this.salt!));

        this.send(new ServerSignS2CPacket(serverId, identity, sig, requireLogin));

        // Do not proceed immediately upon login;
        // on the client side, use `authGate` to block subsequent packets until the signature verification is complete.
        if (requireLogin) return;

        this.state = NegotiateState.ATTEMPT_LOGIN;
        void this.finishLogin();
    }

    public async onClientLogin(packet: LoginC2SPacket) {
        if (this.isInvalid(NegotiateState.SESSION_ENCRYPTED)) return;
        this.state = NegotiateState.ATTEMPT_LOGIN;

        const key = packet.key;
        const verify = new PlayerLogin(ServerStorage.DB, this.profile.clientId);
        const result = await verify.login(key);
        if (result === LoginResult.NOT_REGISTRY) {
            this.handleLogin(await verify.registry(key));
            return;
        }

        this.handleLogin(result);
    }

    private handleLogin(result: LoginResult) {
        switch (result) {
            case LoginResult.LOGIN_SUCCESS:
                console.log(`Player "${this.profile.name}" login with passkey`);
                void this.finishLogin();
                break;
            case LoginResult.INVALID_KEY:
                this.disconnect(INVALID_KEY);
                break;
            case LoginResult.UNMATCH_PASSKEY:
                this.disconnect(UNMATCH_PASSKEY);
                break;
            case LoginResult.INTERNAL_ERROR:
                this.disconnect(ServerNegotiateHandler.INTERNAL_ERROR);
                break;
            default:
                this.disconnect(ServerNegotiateHandler.INVALID_STATE);
                break;
        }
    }

    private async finishLogin() {
        if (this.isInvalid(NegotiateState.ATTEMPT_LOGIN)) return;

        const key = this.privateKey;
        const session = this.session;
        if (!key || !session || !this.group) {
            this.disconnect(ServerNegotiateHandler.INVALID_STATE);
            return;
        }
        this.privateKey = null;
        this.session = null;

        const iv = session.nonce();
        const wrappered = await wrapKey(key, iv, this.group);
        this.state = NegotiateState.LOGIN;

        // success login, send group key now.
        this.send(new GroupKeyS2CPacket(new Uint8Array(wrappered), iv));
    }

    public onClientFinishNegotiate() {
        if (this.isInvalid(NegotiateState.LOGIN)) return;
        this.state = NegotiateState.PROTOCOL_SWITCHING;
        // here got two branch, encrypted nor not, so must announce client finish.
        this.send(ServerAllowConfigS2CPacket.INSTANCE);
    }

    public onClientPromoteToConfig(_: ClientStartConfigC2SPacket) {
        if (this.isInvalid(NegotiateState.PROTOCOL_SWITCHING)) return;

        const config = new ServerConfigHandler(this.server, this.connection, this.profile);
        this.connection.cleanReceived();
        this.connection.setInbound(ConfigProtocols.CLIENT_BOUND, config);
        this.connection.setOutBound(ConfigProtocols.SERVER_BOUND);
        this.state = NegotiateState.FINISH;
        config.startConfiguration();
    }

    private isInvalid(state: NegotiateState): boolean {
        if (state === this.state) return false;
        this.disconnect(ServerNegotiateHandler.INVALID_STATE);
        return true;
    }

    public override broadcast() {
        throw new Error('Negotiate state cannot broadcast');
    }

    public override tick() {
        this.connection.checkActivate(20_000);
    }

    protected override playerProfile(): GameProfile | null {
        return this.profile;
    }

    public getPhase(): ConnectionState {
        return ConnectionState.NEGOTIATION;
    }
}

const enum NegotiateState {
    EXPORT_PUB_KEY,
    PENDING_EXPORT,
    IMPORT_PEER,
    PENDING_IMPORT,
    SESSION_ENCRYPTED,
    ATTEMPT_LOGIN,
    LOGIN,
    PROTOCOL_SWITCHING,
    FINISH,
    CANCEL,
}
import type {NovaFlightServer} from "../../NovaFlightServer.ts";
import type {Payload} from "../../../network/Payload.ts";
import type {Return} from "../../../type/types.ts";
import type {ServerConnection} from "../ServerConnection.ts";
import type {PacketListener} from "../../../network/PacketListener.ts";
import type {ConnectionState} from "../../../network/ConnectionState.ts";
import type {GameProfile} from "../../entity/GameProfile.ts";
import {NetworkSide} from "../../../network/NetworkSide.ts";
import {Log} from "../../../utils/Log.ts";
import {PongS2CPacket} from "../../../network/packet/s2c/PongS2CPacket.ts";
import {WebSocketBus} from "../../../network/WebSocketBus.ts";

export abstract class ServerCommonHandler implements PacketListener {
    public static readonly INTERNAL_ERROR = 'network.server.internal';
    public static readonly LOGOUT = 'network.disconnect.logout';
    public static readonly ILLEGAL_CHARACTER = 'network.disconnect.illegal_character';
    public static readonly INVALID_STATE = 'network.disconnect.invalid.state';
    public static readonly DUPLICATE_PLAYER = 'network.disconnect.duplicate_player';

    protected readonly server: NovaFlightServer;
    protected readonly connection: ServerConnection;

    protected constructor(server: NovaFlightServer, connection: ServerConnection) {
        this.server = server;
        this.connection = connection;
    }

    public side(): NetworkSide {
        return NetworkSide.SERVER;
    }

    public onDisconnected() {
        if (this.isHost()) {
            console.log('[Server] Stopping singleplayer server as player logged out');
            this.server.halt().then();
        }
    }

    public onPing(): void {
        this.send(PongS2CPacket.INSTANCE);
    }

    public accept(packet: Payload): void {
        packet.accept(this);
    }

    public send(packet: Payload): void {
        this.connection.send(packet);
    }

    public broadcast(packet: Payload): void {
        this.server.networkBus.broadcast(packet);
    }

    public disconnect(reason: string, args?: string[]): void {
        this.connection.disconnect(reason, args);
    }

    public addr() {
        return this.connection.address;
    }

    public forceDisconnect(): void {
        this.connection.forceDisconnect();
    }

    protected isHost() {
        const profile = this.playerProfile();
        return profile === null ? false : this.server.isHost(profile);
    }

    protected abstract playerProfile(): GameProfile | null;

    public tick() {
    }

    public clear(): void {
    }

    public abstract getPhase(): ConnectionState;

    public static* buildBatch<T, P extends Payload, B extends Payload>(
        entries: Iterable<T>,
        c0: Return<T, P>,
        c1: Return<P[], B>,
        maxSize = WebSocketBus.MAX_ESTIMATE
    ) {
        let currentSize = 0;
        const currentBatch: P[] = [];
        for (const entry of entries) {
            const packet = c0(entry);
            const estSize = packet.estimateSize!();

            if (estSize >= maxSize) {
                Log.warn(`Packet ${packet} to large, skip sync`);
                continue;
            }

            if (currentSize + estSize >= maxSize && currentBatch.length > 0) {
                yield c1(currentBatch);
                currentBatch.length = 0;
                currentSize = 0;
            }
            currentBatch.push(packet);
            currentSize += estSize;
        }

        if (currentBatch.length > 0) {
            yield c1(currentBatch);
        }
    }

    public static* buildBatchWithEst<T, B>(
        entries: Iterable<T>,
        estimateSize: Return<T, number>,
        buildBatch: Return<T[], B>,
        maxPacketSize = WebSocketBus.MAX_ESTIMATE
    ) {
        let currentSize = 0;
        const currentBatch: T[] = [];

        for (const entry of entries) {
            const estSize = estimateSize(entry);

            if (estSize >= maxPacketSize) {
                Log.warn(`Entry too large (${estSize} >= ${maxPacketSize}), skipped`);
                continue;
            }

            if (currentSize + estSize > maxPacketSize && currentBatch.length > 0) {
                yield buildBatch(currentBatch);
                currentBatch.length = 0;
                currentSize = 0;
            }

            currentBatch.push(entry);
            currentSize += estSize;
        }

        if (currentBatch.length > 0) {
            yield buildBatch(currentBatch);
        }
    }
}
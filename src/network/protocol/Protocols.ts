import {hashCode} from "../../utils/hash.ts";
import {CryptoSuite} from "../crypto/CryptoSuite.ts";
import {RelayProtocols} from "./RelayProtocols.ts";
import {HandshakeProtocols} from "./HandshakeProtocols.ts";
import {ConfigProtocols} from "./ConfigProtocols.ts";
import {PlayProtocol} from "./PlayProtocol.ts";
import {RelayCodeMap} from "../RelayCodeMap.ts";
import {DisconnectProtocol} from "./DisconnectProtocol.ts";

export class Protocols {
    public static VERSION: number;

    public static settle() {
        RelayCodeMap.init();
        this.VERSION = hashCode([
            new CryptoSuite(),
            RelayProtocols.RELAY,
            HandshakeProtocols.SERVER_SIDE,
            HandshakeProtocols.CLIENT_SIDE,
            ConfigProtocols.SERVER_SIDE,
            ConfigProtocols.CLIENT_SIDE,
            PlayProtocol.SERVER_SIDE,
            PlayProtocol.CLIENT_SIDE,
            DisconnectProtocol.CLIENT_SIDE,
        ]);
        Object.freeze(this);
    }
}
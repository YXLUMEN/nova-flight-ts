import {isServer} from "../../configs/RuntimeConfig.ts";
import {IpcRequester} from "./IpcRequester.ts";

export const workerIPC = isServer ? new IpcRequester(self) : null!;

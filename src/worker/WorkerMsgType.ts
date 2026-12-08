export const enum Main2WorkerType {
    START_SERVER,
    STOP_SERVER,
    START_TICKING,
    STOP_TICKING,
    LOADED_SAVE_DATA,
    SAVE_ALL,
}

export const enum Worker2MainType {
    WORKER_READY,
    SERVER_START,
    SERVER_STOP,
    SERVER_SHUTDOWN,
    SAVED,
}
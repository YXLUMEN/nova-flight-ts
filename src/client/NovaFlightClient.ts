import type {Consumer, UUID} from "../type/types.ts";
import type {ClientStartup} from "./ClientStartup.ts";
import type {ConnectionContext} from "./network/ConnectionContext.ts";
import type {ClientBus} from "./network/bus/ClientBus.ts";
import type {LocalPlayerEntity} from "./entity/LocalPlayerEntity.ts";
import type {ServerWorker} from "../worker/ServerWorker.ts";
import type {ClientRecordManager} from "./data/ClientRecordManager.ts";
import type {ClientChannel} from "./network/channel/ClientChannel.ts";
import {openOnLan, stopServer} from "./ipc/integrated_server.ts";
import {stopLanAnnounce} from "./ipc/lan_discovery.ts";
import {empty, sleep, timeout} from "../utils/util.ts";
import {DEFAULT_CONFIG, isDev, RuntimeConfig} from "../configs/RuntimeConfig.ts";
import {appEvent} from "../event/EventBus.ts";
import {InputManager} from "./input/InputManager.ts";
import {ClientWindow} from "./render/ClientWindow.ts";
import {BGMManager} from "../sound/BGMManager.ts";
import {ClientWorld} from "./ClientWorld.ts";
import {RegistryManager} from "../registry/RegistryManager.ts";
import {ClientCommandManager} from "./command/ClientCommandManager.ts";
import {ClientMultiGameManger} from "./ClientMultiGameManger.ts";
import {ClientChat} from "./command/ClientChat.ts";
import {ClientSavesManager} from "./storage/ClientSavesManager.ts";
import {AudioManager} from "../sound/AudioManager.ts";
import {StatisticManager} from "./statistic/StatisticManager.ts";
import {ClientConnection} from "./network/ClientConnection.ts";
import {WorldRenderer} from "./render/WorldRenderer.ts";
import {SoundSystem} from "../sound/SoundSystem.ts";
import {SoundEvents} from "../sound/SoundEvents.ts";
import {TranslatableText} from "../i18n/TranslatableText.ts";
import {ClientInputEvents} from "./input/ClientInputEvents.ts";
import {ClientCommandSource} from "./command/ClientCommandSource.ts";
import {ClientPlayHandler} from "./network/handler/ClientPlayHandler.ts";
import {TickRateManager} from "../world/TickRateManager.ts";
import {ClientConnector} from "./network/ClientConnector.ts";
import {GameStart} from "../event/events/game/GameStart.ts";
import {ClientDefaultEvents} from "./ClientDefaultEvents.ts";
import {GamePause} from "../event/events/game/GamePause.ts";
import {Main2WorkerType, Worker2MainType} from "../worker/WorkerMsgType.ts";
import {RacePromise} from "../utils/RacePromise.ts";
import {GuiLayer} from "./render/ui/GuiLayer.ts";
import {StartScreen} from "./page/compound/StartScreen.ts";
import {FakeClientBus} from "./network/bus/FakeClientBus.ts";
import {Log} from "../utils/Log.ts";
import {SocketAddr} from "../network/SocketAddr.ts";

export class NovaFlightClient {
    private static readonly SERVER_SHUTDOWN_TIMEOUT = 8000;

    private static INSTANCE: NovaFlightClient;

    public readonly clientId: UUID;
    public readonly version: number;
    public readonly protocolVersion: number;
    public readonly playerName: string;

    public readonly window: ClientWindow;
    public readonly layer: GuiLayer;
    public readonly input: InputManager;
    public readonly globalSound: SoundSystem = new SoundSystem();

    protected clientBus: ClientBus;
    public readonly connection: ClientConnection;
    public readonly networkHandler: ClientPlayHandler;
    public readonly commandSource: ClientCommandSource;

    private worker: ServerWorker | null = null;
    private isIntegrated = false;

    public readonly worldRender: WorldRenderer;
    public world: ClientWorld | null = null;
    public player: LocalPlayerEntity | null = null;
    public isMultiplayer = false;

    private readonly multiGameManager: ClientMultiGameManger;
    private readonly saveManager: ClientSavesManager;
    private readonly statisticManager: StatisticManager;

    private readonly tickManager: TickRateManager;
    private pause = true;
    private playing = false;
    private last = 0;
    private accumulator = 0;
    private lastRenderTime = 0;
    private renderDisable: Consumer<void> = empty;

    private loopPromise: Promise<void> | null = null;
    private stopWorld: Consumer<void> = empty;

    public readonly registryManager: RegistryManager;
    public readonly recordManager: ClientRecordManager;
    public readonly clientCommandManager: ClientCommandManager;
    public readonly clientChat: ClientChat;

    public constructor(startup: ClientStartup) {
        NovaFlightClient.INSTANCE = this;
        this.clientId = startup.clientId;
        this.version = DEFAULT_CONFIG.gameVersion;
        this.protocolVersion = startup.protocolVersion;
        this.playerName = startup.playerName;

        this.registryManager = startup.manager;
        this.recordManager = startup.record;
        this.window = startup.window;
        this.layer = new GuiLayer(this, 'gui');
        this.worldRender = new WorldRenderer(this);
        this.tickManager = new TickRateManager();

        this.clientBus = FakeClientBus.INSTANCE;
        this.connection = new ClientConnection(SocketAddr.INTEGRATED);
        this.networkHandler = new ClientPlayHandler(this, this.connection);

        this.multiGameManager = new ClientMultiGameManger();
        this.saveManager = new ClientSavesManager();
        this.statisticManager = new StatisticManager();

        this.commandSource = new ClientCommandSource(this);
        this.clientCommandManager = new ClientCommandManager(this.commandSource);
        this.clientChat = new ClientChat(this);

        this.input = new InputManager(this.window.canvas);
        this.layer.gui.input = this.input;
        ClientInputEvents.registryAll(this, this.input);

        this.safeExit = this.safeExit.bind(this);
        this.runTick = this.runTick.bind(this);
    }

    public static instance(): NovaFlightClient {
        return this.INSTANCE;
    }

    public async startClient() {
        ClientDefaultEvents.registryEvents();

        if (isDev) AudioManager.setDisable(true);
        BGMManager.init();

        while (true) {
            const looped = this.createWorldStopPromise();
            const breakLoop = await this.userSelect();
            if (breakLoop) break;

            await looped;
            this.loopPromise = null;

            // cleanup
            if (this.isIntegrated) {
                await stopServer();
                await stopLanAnnounce();
            }
            this.layer.destroyScreen();
            this.window.resize();
        }

        this.connection.clean();
    }

    private async userSelect(): Promise<boolean> {
        const startScreen = new StartScreen(this, RuntimeConfig.devVersion);
        this.layer.gui.open(startScreen);

        const action = await startScreen.wait();
        if (action === 'exit') return true;

        const ctx = new NovaFlightClient.ConnectCtx(this);
        const connector = new ClientConnector(ctx);

        if (action === 'start') {
            this.isIntegrated = true;
            this.layer.gui.open(this.saveManager);
            const saveName = await this.saveManager.chooseSave();
            if (saveName === null) {
                this.stopWorld();
                return false;
            }

            if (RuntimeConfig.generalMode) await connector.startGeneralServer(saveName);
            else await connector.startIntegratedServer(saveName);
            return false;
        }
        if (action === 'multiplayer') {
            this.isIntegrated = false;
            await connector.connectToServer();
            return false;
        }
        if (action === 'statistic') {
            this.layer.gui.open(this.statisticManager);
            await this.statisticManager.selectItem();
            this.stopWorld();
            return false;
        }
        return false;
    }

    private runTick(ts: number): void {
        try {
            if (!this.playing) {
                this.stopWorld();
                return;
            }

            const tickDelta = Math.min(0.1, (ts - this.last) / 1000 || 0);
            this.last = ts;
            this.accumulator += tickDelta;

            let step = 0;
            const maxStep = this.tickManager.getMaxStep();
            const perTick = this.tickManager.spt();
            const fixed = this.tickManager.fixed();
            while (this.accumulator >= perTick && step < maxStep) {
                this.tick(perTick, fixed);
                this.accumulator -= perTick;
                step++;
            }

            if (step >= maxStep && this.accumulator >= perTick) {
                const dropped = this.accumulator - (this.accumulator % perTick);
                Log.warn(`[Client] Dropped ${dropped.toFixed(1)}s`);
                this.accumulator %= perTick;
            }

            if (ts - this.lastRenderTime >= RuntimeConfig.perFrame) {
                this.worldRender.render(this.pause ? 1 : this.accumulator / perTick);
                this.lastRenderTime = ts;
            }

            requestAnimationFrame(this.runTick);
        } catch (err) {
            const msg = Error.isError(err) ?
                `[Client] Crash ${err.name}:${err.message} because ${err.cause} at\n${err.stack}` :
                `[Client] Crash ${err}`;

            Log.error(msg);
            this.stopWorld();
        }
    }

    private tick(preTick: number, fixed: number): void {
        this.connection.tick();

        const pause = this.pause && !this.isMultiplayer;
        const dt = pause ? 1 : preTick;
        this.window.hud.tick(dt);
        if (this.world && !pause) {
            this.worldRender.tick(dt, fixed);
            this.world.tick(fixed);
        }
        this.input.updateEndFrame();
    }

    private createWorldStopPromise(): Promise<void> {
        if (this.loopPromise) return this.loopPromise;
        this.stopWorld();

        const resolvers = Promise.withResolvers<void>();
        this.loopPromise = resolvers.promise;
        this.stopWorld = () => this.bindStopWorld(resolvers);
        return resolvers.promise;
    }

    private bindStopWorld(resolvers: PromiseWithResolvers<void>) {
        const {promise, resolve} = resolvers;
        if (promise !== this.loopPromise) {
            resolve();
            Log.warn('[Client] Unmatch loop promise.');
            return;
        }

        this.stopWorld = empty;
        this.playing = false;

        console.log('[Client] Stopping world');

        // clear world
        this.worldRender.setWorld(null);
        this.window.hud.setPlayer(null);
        this.recordManager.setWorker(null);
        this.world?.close();
        this.world = null;
        this.player = null;
        this.isMultiplayer = false;

        // reset loop
        this.last = 0;
        this.accumulator = 0;

        // unbind channel
        this.connection.clean();
        this.changeBus(FakeClientBus.INSTANCE);

        // terminate worker
        const worker = this.worker;
        if (!worker) {
            resolve();
            return;
        }

        worker.halt().then(reason => {
            resolve();
            if (this.worker !== worker) return;
            this.worker = null;
            if (reason) this.leaveAndShow(String(reason));
        });
    }

    // stop world next tick while world ticking
    public requireStop(): void {
        this.playing = false;
    }

    private safeExit() {
        if (this.playing) this.requireStop();
        else this.stopWorld();
    }

    // show exit message and then leave world
    public leaveGame(): void {
        this.layer.showNotice(TranslatableText.of('start.leave'));
        this.safeExit();
    }

    public leaveAndShow(message: string | TranslatableText): void {
        this.layer.showNotice(message, TranslatableText.of('start.confirm'), this.safeExit);
    }

    public async joinGame(world: ClientWorld): Promise<void> {
        if (this.layer.hasNotice()) {
            this.layer.showNotice(TranslatableText.of('start.join_game'), null, empty);
        }

        await sleep(200);
        // host finish login, allow relay accept connect from lan.
        await openOnLan(true);

        this.world = world;
        this.worldRender.setWorld(world);
        if (!this.playing) {
            this.playing = true;
            this.runTick(0);
        }
        if (!this.isIntegrated) this.isMultiplayer = true;

        appEvent.emit(new GameStart());
        this.window.canvas.style.cursor = 'none';
        this.layer.closeNotice();
        this.clientCommandManager.clearParseCache();
    }

    public isPause(): boolean {
        return this.pause;
    }

    public setPause(bl: boolean): void {
        if (bl && !this.pause) {
            this.pause = true;
            this.worker?.post({m2w: Main2WorkerType.STOP_TICKING});
            appEvent.emit(new GamePause(true));

            if (!this.player?.clientInventory.isOpen) {
                this.renderDisable = this.worldRender.disable();
            }

            this.globalSound.playSound(SoundEvents.UI_BUTTON_PRESSED);
            if (this.isIntegrated && this.world) {
                this.world.worldSound.pauseAll().catch(console.error);
            }
            this.window.canvas.style.cursor = 'crosshair';
        } else if (!bl && this.pause) {
            this.pause = false;
            this.worker?.post({m2w: Main2WorkerType.START_TICKING});
            appEvent.emit(new GamePause(false));

            this.renderDisable();
            this.renderDisable = empty;

            this.globalSound.playSound(SoundEvents.UI_PAGE_SWITCH);
            this.world?.worldSound.resumeAll().catch(console.error);
            this.window.canvas.style.cursor = 'none';
        }
    }

    public async saveAll(): Promise<void> {
        if (!this.worker) return;
        const {promise, resolve} = Promise.withResolvers<void>();
        const ctrl = new AbortController();
        const race = new RacePromise();

        this.worker.post({m2w: Main2WorkerType.SAVE_ALL});
        this.worker.addEventListener('message', event => {
            if (event.data.w2m === Worker2MainType.SAVED) {
                resolve();
                ctrl.abort();
            }
        }, {signal: ctrl.signal});

        await race.wait(promise, timeout(NovaFlightClient.SERVER_SHUTDOWN_TIMEOUT, race.signal())).catch();
        resolve();
        ctrl.abort();
    }

    public onGameOver(): void {
        this.networkHandler.clear();
        document.getElementById('tech-shell')!.classList.add('hidden');
    }

    public getServerWorker(): ServerWorker | null {
        return this.worker;
    }

    public getTickManager() {
        return this.tickManager;
    }

    public changeBus(bus: ClientBus) {
        if (this.playing) throw new Error('Can not change bus while playing');
        this.clientBus = bus;
    }

    public netBus() {
        return this.clientBus;
    }

    public setChannel(channel: ClientChannel) {
        this.clientBus.setChannel(channel);
        this.connection.channelActive(channel);
    }

    private static readonly ConnectCtx = class implements ConnectionContext {
        public readonly client: NovaFlightClient;
        public readonly stop: Consumer<void>;

        public constructor(client: NovaFlightClient) {
            this.client = client;
            this.stop = client.stopWorld;
        }

        public async getServerAddr(): Promise<SocketAddr | null> {
            this.client.layer.gui.open(this.client.multiGameManager);
            const str = await this.client.multiGameManager.getServerAddress();
            return str ? SocketAddr.from(str) : null;
        }

        public hasWorker(): boolean {
            return this.client.worker !== null;
        }

        public setWorker(worker: ServerWorker | null) {
            if (worker === null) this.client.worker?.halt();
            this.client.worker = worker;
        }
    }
}
import type {ClientCommandSource} from "./ClientCommandSource.ts";
import type {CommandSource} from "../../command/CommandSource.ts";
import type {ServerCommandSource} from "../../server/command/ServerCommandSource.ts";
import type {Suggestion} from "../../brigadier/suggestion/Suggestion.ts";
import type {ParseResults} from "../../brigadier/ParseResults.ts";
import type {Consumer} from "../../type/types.ts";
import {debounce} from "../../utils/util.ts";
import {isDev} from "../../configs/RuntimeConfig.ts";
import {CommandManager} from "../../command/CommandManager.ts";
import {MusicCommand} from "../../command/cmd/MusicCommand.ts";
import {DebugModeCommand} from "../../command/cmd/DebugModeCommand.ts";
import {ClientSettingsCommand} from "../../command/cmd/ClientSettingsCommand.ts";
import {CommandBarCommand} from "../../command/cmd/CommandBarCommand.ts";
import {CommandDispatcher} from "../../brigadier/CommandDispatcher.ts";
import {KillCommand} from "../../command/cmd/KillCommand.ts";
import {WorldDifficultCommand} from "../../command/cmd/WorldDifficultCommand.ts";
import {StatusEffectCommand} from "../../command/cmd/StatusEffectCommand.ts";
import {ClientSuggestionPopup} from "./ClientSuggestionPopup.ts";
import {ClientCommandPanel} from "./ClientCommandPanel.ts";
import {MemoryLRU} from "../../utils/collection/MemoryLRU.ts";
import {StringReader} from "../../brigadier/StringReader.ts";
import {SummonEntityCommand} from "../../command/cmd/SummonEntityCommand.ts";
import {StageCommand} from "../../command/cmd/StageCommand.ts";
import {KickCommand} from "../../command/cmd/KickCommand.ts";
import {GiveCommand} from "../../command/cmd/GiveCommand.ts";
import {ScoreCommand} from "../../command/cmd/ScoreCommand.ts";
import {ClientStorage} from "../storage/ClientStorage.ts";
import {LangCommand} from "../../command/cmd/LangCommand.ts";
import {ClientFixCommand} from "../../command/cmd/ClientFixCommand.ts";
import {Suggestions} from "../../brigadier/suggestion/Suggestions.ts";
import {DamageCommand} from "../../command/cmd/DamageCommand.ts";
import {SoundCommand} from "../../command/cmd/SoundCommand.ts";
import {TickCommand} from "../../command/cmd/TickCommand.ts";
import {RemoveCommand} from "../../command/cmd/RemoveCommand.ts";
import {CommandBarProxy} from "../page/compound/CommandBarProxy.ts";
import {ParticleCommand} from "../../command/cmd/ParticleCommand.ts";
import {TechCommand} from "../../command/cmd/TechCommand.ts";
import {BanCommand} from "../../command/cmd/BanCommand.ts";
import {UnbanCommand} from "../../command/cmd/UnbanCommand.ts";
import {LoginCommand} from "../../command/cmd/LoginCommand.ts";
import {PlayerCommand} from "../../command/cmd/PlayerCommand.ts";
import {ClientDebugCommand} from "../../command/cmd/ClientDebugCommand.ts";
import {ItemDataCommand} from "../../command/cmd/ItemDataCommand.ts";
import {EntityDataCommand} from "../../command/cmd/EntityDataCommand.ts";

const COMMAND_HISTORY_ID = 'history';
const MAX_CHAT_HISTORY = 128;

export class ClientCommandManager extends CommandManager implements EventListenerObject {
    private readonly clientDispatcher: CommandDispatcher<ClientCommandSource> = new CommandDispatcher();
    private readonly source: ClientCommandSource;

    private pendingStorage: number | null = null;
    private historyIndex = -1;
    private readonly usedCommands: string[] = [];

    public readonly proxy: CommandBarProxy;
    private readonly popup: ClientSuggestionPopup;
    private readonly commandPanel: ClientCommandPanel;
    private readonly commandInput: HTMLInputElement;
    private readonly bounceGiveSuggestions: Consumer<void>;

    private readonly parseCache: MemoryLRU<string, ParseResults<any>[]> = new MemoryLRU(24);
    private readonly suggestionCache: MemoryLRU<string, Suggestion[]> = new MemoryLRU(24);
    private suggestionsLength = 0;
    private completionIndex = -1;

    public constructor(source: ClientCommandSource) {
        super();
        const commandInput = document.getElementById('command-input') as HTMLInputElement;
        const commandBar = document.getElementById('command-bar') as HTMLLabelElement;
        const commandPanel = document.getElementById('command-panel') as HTMLDivElement;

        this.source = source;
        this.commandInput = commandInput;
        this.popup = new ClientSuggestionPopup(commandBar, commandInput);
        this.commandPanel = new ClientCommandPanel(commandPanel, commandBar, commandInput);
        this.proxy = new CommandBarProxy(this, this.popup, this.commandPanel);

        this.bounceGiveSuggestions = debounce(this.giveSuggestions, 100);
        this.persistentStorage = this.persistentStorage.bind(this);

        commandBar.addEventListener('keydown', this);
        commandInput.addEventListener('input', this);
        this.registry();
        void this.loadPersistentStorage();
    }

    public handleEvent(event: Event) {
        if (event.type === 'keydown') {
            this.onKeyDown(<KeyboardEvent>event);
        } else if (event.type === 'input') {
            this.bounceGiveSuggestions();
        }
    }

    private onKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'Enter':
            case 'NumpadEnter': {
                event.preventDefault();
                event.stopImmediatePropagation();
                this.popup.cleanPopup();

                const input = this.commandInput.value;
                if (input.length <= 0) return;

                if (this.usedCommands.at(-1) !== input) {
                    this.usedCommands.push(input);
                }

                if (this.usedCommands.length > MAX_CHAT_HISTORY) {
                    this.usedCommands.shift();
                }

                if (this.pendingStorage !== null) cancelIdleCallback(this.pendingStorage);
                this.pendingStorage = requestIdleCallback(this.persistentStorage, {timeout: 8000});

                this.historyIndex = -1;
                this.commandInput.value = '';

                if (!input.startsWith('/')) {
                    this.source.client.clientChat.sendMessage(input);
                    return;
                }

                this.resetSuggestionLen();
                this.executeCommand(input);
                return;
            }
            case 'ArrowUp': {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (this.popup.getPopups()) {
                    this.completionIndex = (this.completionIndex - 1 + this.suggestionsLength) % this.suggestionsLength;
                    this.popup.highlightPopupItem(this.completionIndex);
                    return;
                }

                if (this.usedCommands.length <= 0) return;
                if (this.historyIndex === -1) {
                    this.historyIndex = this.usedCommands.length - 1;
                } else if (this.historyIndex > 0) {
                    this.historyIndex--;
                }
                this.commandInput.value = this.usedCommands[this.historyIndex];
                return;
            }
            case 'ArrowDown': {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (this.popup.getPopups()) {
                    this.completionIndex = (this.completionIndex + 1) % this.suggestionsLength;
                    this.popup.highlightPopupItem(this.completionIndex);
                    return;
                }

                if (this.usedCommands.length <= 0) return;
                if (this.historyIndex >= 0 && this.historyIndex < this.usedCommands.length - 1) {
                    this.historyIndex++;
                    this.commandInput.value = this.usedCommands[this.historyIndex];
                } else {
                    this.historyIndex = -1;
                    this.commandInput.value = '';
                }
                return;
            }
            case 'Tab' : {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!this.popup.getPopups()) return;

                // 轮询并应用
                this.popup.highlightPopupItem(this.completionIndex);
                const activeItem = this.popup.getActiveItem();
                this.completionIndex = (this.completionIndex + 1) % this.suggestionsLength;

                if (!activeItem) return;

                this.popup.applySuggestion(activeItem.textContent);
                return;
            }
        }

        if (event.ctrlKey && event.code === 'Space') {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.bounceGiveSuggestions();
        }

        if (event.ctrlKey && event.code === 'KeyW') {
            event.preventDefault();
            event.stopImmediatePropagation();
            const cursor = this.commandInput.selectionStart ?? 0;
            const text = this.commandInput.value;

            let start = cursor;
            while (start > 0 && text[start - 1] !== ' ') {
                start--;
            }
            let end = cursor;
            while (end < text.length && text[end] !== ' ') {
                end++;
            }
            this.commandInput.setSelectionRange(start, end);
            return;
        }
    }

    // 建议与用法

    private async giveSuggestions() {
        const command = this.commandInput.value;
        if (!command.startsWith('/')) {
            this.popup.cleanPopup();
            return;
        }

        const cache = this.suggestionCache.get(command);
        if (cache) {
            this.renderSuggestions(cache);
            return;
        }

        const cursor = this.commandInput.selectionStart ?? command.length;

        const reader = new StringReader(command);
        reader.skip();
        if (reader.peek() === '/') return;
        const cloneReader = StringReader.fromReader(reader);

        const clientResults = this.clientDispatcher.parseReader(reader, this.source);
        // @ts-expect-error 尝试服务端命令解析
        const serverResults = this.dispatcher.parseReader(cloneReader, this.source);

        const clientSuggestions = serverResults.context.nodes.length > 0 ?
            await Suggestions.empty() :
            await this.clientDispatcher.getCompletionSuggestionsWithCursor(clientResults, cursor);
        const serverSuggestions = clientResults.context.nodes.length > 0 ?
            await Suggestions.empty() :
            await this.dispatcher.getCompletionSuggestionsWithCursor(serverResults, cursor);

        const suggestions = clientSuggestions.collect().concat(serverSuggestions.collect());
        this.suggestionCache.set(command, suggestions);
        this.parseCache.set(command, [clientResults, serverResults]);

        this.renderSuggestions(suggestions);
    }

    private showUsages() {
        const cache = this.parseCache.get(this.commandInput.value);
        if (!cache) return;

        const cursor = this.commandInput.selectionStart ?? this.commandInput.value.length;
        const usage: string[] = [];

        const clientCommandBuilder = cache[0].context;
        const clientSuggestionContext = clientCommandBuilder.findSuggestionContext(cursor);
        if (clientSuggestionContext.parent.getType() !== 0) {
            usage.push(...this.clientDispatcher.getAllUsage(clientSuggestionContext.parent, this.source));
        }

        const serverCommandBuilder = cache[1].context;
        const serverSuggestionContext = serverCommandBuilder.findSuggestionContext(cursor);
        if (serverSuggestionContext.parent.getType() !== 0) {
            // @ts-expect-error
            usage.push(...this.dispatcher.getAllUsage(serverSuggestionContext.parent, this.source));
        }

        if (usage.length > 0) {
            this.popup.renderPopup(usage, cursor, cursor);
        }
    }

    private renderSuggestions(suggestions: Suggestion[]) {
        if (suggestions.length === 0) {
            this.resetSuggestionLen();
            this.popup.cleanPopup();
            this.showUsages();
            return;
        }

        const texts = suggestions.map(s => s.getText());
        const range = suggestions[0].getRange();

        this.popup.renderPopup(texts, range.getStart(), range.getEnd());

        this.suggestionsLength = texts.length;
        this.completionIndex = 0;

        this.popup.highlightPopupItem(this.completionIndex);
    }

    /** @inner */
    public resetSuggestionLen() {
        this.suggestionsLength = 0;
        this.completionIndex = -1;
    }

    private async loadPersistentStorage(): Promise<void> {
        const result = await ClientStorage.DB.get<{ id: string; commands: string[] }>(
            'command_history',
            COMMAND_HISTORY_ID
        );
        if (result.isErr()) return;

        const array = result.unwrap()?.commands;
        if (Array.isArray(array)) {
            this.usedCommands.length = 0;
            this.usedCommands.push(...array);
        }
    }

    private persistentStorage(): void {
        void ClientStorage.DB.update('command_history', {
            id: COMMAND_HISTORY_ID,
            commands: this.usedCommands,
        });
    }

    public clearHistory() {
        this.usedCommands.length = 0;
        this.persistentStorage();
    }

    public async dumpHistory() {
        const result = await ClientStorage.DB.get<any>('command_history', COMMAND_HISTORY_ID);
        return result.map(v => {
            const cmd = v.commands;
            return Array.isArray(cmd) ? cmd.join('\n') : '';
        })
    }

    /**
     * 清除解析缓存和建议
     * */
    public clearParseCache(): void {
        this.parseCache.clear();
        this.suggestionCache.clear();
        this.resetSuggestionLen();
        this.popup.cleanPopup();
    }

    public getInput(): string {
        return this.commandInput.value;
    }

    // 消息控制

    public addPlainMessage(msg: string): void {
        this.commandPanel.addPlainMessage(msg);
    }

    public isShow() {
        return this.commandPanel.isShowing();
    }

    public clearAllMessages(): void {
        this.commandPanel.clearAllMessages();
    }

    // 命令执行与注册

    public override registry(): void {
        MusicCommand.registry(this.clientDispatcher);
        ClientFixCommand.registry(this.clientDispatcher);
        ClientSettingsCommand.registry(this.clientDispatcher);
        CommandBarCommand.registry(this.clientDispatcher);
        LangCommand.registry(this.clientDispatcher);
        SoundCommand.registry(this.clientDispatcher);
        ParticleCommand.registry(this.clientDispatcher);
        if (isDev) ClientDebugCommand.registry(this.clientDispatcher);

        // noinspection DuplicatedCode
        KillCommand.registry(this.dispatcher);
        DebugModeCommand.registry(this.dispatcher);
        WorldDifficultCommand.registry(this.dispatcher);
        StatusEffectCommand.registry(this.dispatcher);
        SummonEntityCommand.registry(this.dispatcher);
        StageCommand.registry(this.dispatcher);
        KickCommand.registry(this.dispatcher);
        GiveCommand.registry(this.dispatcher);
        ScoreCommand.registry(this.dispatcher);
        DamageCommand.registry(this.dispatcher);
        TickCommand.registry(this.dispatcher);
        RemoveCommand.registry(this.dispatcher);
        TechCommand.registry(this.dispatcher);
        BanCommand.registry(this.dispatcher);
        UnbanCommand.registry(this.dispatcher);
        LoginCommand.registry(this.dispatcher);
        PlayerCommand.registry(this.dispatcher);
        ItemDataCommand.registry(this.dispatcher);
        EntityDataCommand.registry(this.dispatcher);
    }

    public override executeWithPrefix(source: CommandSource, input: string): void {
        input = input.trim();
        const command = input.startsWith('/') ? input.slice(1) : input;
        if (command.length === 0) return;

        // 尝试解析服务端命令
        const serverResults = this.dispatcher.parse(command, source as ServerCommandSource);
        const contextBuilder = serverResults.context;
        const context = contextBuilder.build(command);
        const lastNode = context.nodes.at(-1);
        if (lastNode) {
            this.source.client.networkHandler.sendCommand(command);
            return;
        }

        const clientResults = this.clientDispatcher.parse(command, source as ClientCommandSource);
        this.executeClient(clientResults, command);
    }

    public executeCommand(command: string) {
        this.executeWithPrefix(this.source, command);
    }

    private executeClient(parseResults: ParseResults<ClientCommandSource>, command: string): void {
        try {
            const contextBuilder = parseResults.context;

            const context = contextBuilder.build(command);
            const lastNode = context.nodes.at(-1);
            if (!lastNode) {
                this.commandPanel.addPlainMessage(`\x1b[91mNo such command: "${command}"`);
                return;
            }

            const node = lastNode.node;
            const cmd = node.getCommand();
            if (cmd) {
                if (parseResults.reader.canRead()) {
                    this.commandPanel.addPlainMessage(this.unconsumed(parseResults));
                    return;
                }

                const result = cmd(context) as unknown;
                if (result instanceof Promise) {
                    result.catch(err => this.commandPanel.addPlainMessage(`\x1b[91m${err?.message ?? err}`));
                }
                return;
            }

            const requiredArgs: string[] = node.iterChildren()
                .filter(child => child.getType() === 2)
                .map(arg => arg.getName())
                .toArray();

            if (requiredArgs.length > 0) {
                this.commandPanel.addPlainMessage(
                    `\x1b[91mMust provide at least one argument: "${requiredArgs.join('|')}"`);
                return;
            }

            this.commandPanel.addPlainMessage(`\x1b[91mCommand "${node.getName()}" is not executable, with command: "${command}"`);
        } catch (err) {
            console.error(`[Client] Failed to execute command for command "${command}": ${err}`);

            for (const exception of parseResults.exceptions.values()) {
                this.commandPanel.addPlainMessage(exception.message);
                console.warn(exception);
            }

            if (Error.isError(err)) {
                this.commandPanel.addPlainMessage(err.message);
            }
        }
    }
}
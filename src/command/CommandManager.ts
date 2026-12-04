import {CommandDispatcher} from "../brigadier/CommandDispatcher.ts";
import type {ParseResults} from "../brigadier/ParseResults.ts";
import type {ServerCommandSource} from "../server/command/ServerCommandSource.ts";
import type {CommandSource} from "./CommandSource.ts";

// noinspection ExceptionCaughtLocallyJS
export abstract class CommandManager {
    protected readonly dispatcher: CommandDispatcher<ServerCommandSource> = new CommandDispatcher();

    public executeWithPrefix(source: ServerCommandSource, input: string): void {
        const command = input.startsWith("/") ? input.slice(1) : input;
        this.execute(this.dispatcher.parse(command, source), command);
    }

    public execute(parseResults: ParseResults<ServerCommandSource>, command: string): void {
        try {
            const contextBuilder = parseResults.context;

            const context = contextBuilder.build(command);
            const lastNode = context.nodes.at(-1);
            if (!lastNode) {
                throw Error(`\x1b[31mNo such command: "${command}"`);
            }
            const node = lastNode.node;
            const cmd = node.getCommand();
            if (!cmd) {
                if (parseResults.exceptions.size > 0) throw null;
                throw Error(`\x1b[31mCommand "${node.getName()}" is not executable, with command: "${command}"`);
            }

            if (parseResults.reader.canRead()) {
                throw Error(this.unconsumed(parseResults));
            }

            const result = cmd(context) as unknown;
            if (result instanceof Promise) {
                const output = parseResults.context.source.outPut;
                result.catch(err => output.sendMessage(`\x1b[31m${err?.message ?? err}`));
            }
        } catch (err) {
            console.error(`Failed to execute command for command "${command}": ${err}`);

            const output = parseResults.context.source.outPut;
            if (!output.shouldTrackOutput() && !output.cannotBeSilenced()) return;

            for (const exception of parseResults.exceptions.values()) {
                output.sendMessage(exception.message);
                console.warn(exception);
            }

            if (Error.isError(err)) {
                output.sendMessage(err.message);
            }
        }
    }

    protected unconsumed<T extends CommandSource>(parseResults: ParseResults<T>): string {
        return `\x1b[31mIncorrect argument at position ${parseResults.reader.getCursor()}: "${parseResults.reader.getRemaining().trim()}"`;
    }

    public abstract registry(source: CommandSource): void;
}
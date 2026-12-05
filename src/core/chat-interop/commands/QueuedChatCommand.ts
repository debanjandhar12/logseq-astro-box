import {ChatInteropCommandQueue} from "../queue/ChatInteropCommandQueue";
import type {ChatCommand, ChatRuntimeCommand} from "../types";

/** A single operation performed by the mounted chat runtime. */
export abstract class QueuedChatCommand implements ChatCommand {
    protected constructor(private readonly operation: ChatRuntimeCommand) {}

    async execute(): Promise<void> {
        ChatInteropCommandQueue.enqueue(this.operation);
    }

    static enqueueAll(commands: readonly QueuedChatCommand[]): void {
        ChatInteropCommandQueue.enqueueBatch(commands.map((command) => command.operation));
    }
}

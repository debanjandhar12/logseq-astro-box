import {logger} from "../../../logger";
import type {ChatRuntimeCommand} from "../types";

type ChatRuntimeCommandHandler = (command: ChatRuntimeCommand) => Promise<void>;
type Unsubscribe = () => void;

/**
 * Bridges commands invoked from Logseq chrome into the mounted assistant-ui runtime.
 */
export class ChatInteropCommandQueue {
    private static readonly pendingBatches: (readonly ChatRuntimeCommand[])[] = [];

    private static readonly handlers = new Set<ChatRuntimeCommandHandler>();

    private static isFlushing = false;

    static enqueue(command: ChatRuntimeCommand): void {
        ChatInteropCommandQueue.enqueueBatch([command]);
    }

    /** Run one invocation in order, skipping its remaining operations if one fails. */
    static enqueueBatch(commands: readonly ChatRuntimeCommand[]): void {
        if (commands.length === 0) return;
        ChatInteropCommandQueue.pendingBatches.push(commands);
        void ChatInteropCommandQueue.flush();
    }

    static subscribe(handler: ChatRuntimeCommandHandler): Unsubscribe {
        ChatInteropCommandQueue.handlers.add(handler);
        void ChatInteropCommandQueue.flush();

        return () => {
            ChatInteropCommandQueue.handlers.delete(handler);
        };
    }

    private static async flush(): Promise<void> {
        if (ChatInteropCommandQueue.isFlushing) return;
        ChatInteropCommandQueue.isFlushing = true;

        try {
            while (ChatInteropCommandQueue.pendingBatches.length > 0) {
                const handler = ChatInteropCommandQueue.getCurrentHandler();
                if (!handler) return;

                const batch = ChatInteropCommandQueue.pendingBatches[0];
                try {
                    for (const command of batch) await handler(command);
                } catch (error) {
                    logger.error("Failed to execute queued AI Chat command", error);
                } finally {
                    ChatInteropCommandQueue.pendingBatches.shift();
                }
            }
        } finally {
            ChatInteropCommandQueue.isFlushing = false;

            if (
                ChatInteropCommandQueue.pendingBatches.length > 0 &&
                ChatInteropCommandQueue.getCurrentHandler()
            ) {
                void ChatInteropCommandQueue.flush();
            }
        }
    }

    private static getCurrentHandler(): ChatRuntimeCommandHandler | undefined {
        return Array.from(ChatInteropCommandQueue.handlers).at(-1);
    }
}

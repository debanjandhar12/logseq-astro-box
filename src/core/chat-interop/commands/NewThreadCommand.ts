import {QueuedChatCommand} from "./QueuedChatCommand";

/**
 * Creates a new AI Chat thread.
 */
export class NewThreadCommand extends QueuedChatCommand {
    static readonly TYPE = "new-thread";

    constructor() {
        super({type: NewThreadCommand.TYPE});
    }
}

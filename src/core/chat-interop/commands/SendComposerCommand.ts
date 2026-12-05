import {QueuedChatCommand} from "./QueuedChatCommand";

/** Queues submission of the current AI Chat composer text and attachments. */
export class SendComposerCommand extends QueuedChatCommand {
    static readonly TYPE = "send-composer";

    constructor() {
        super({type: SendComposerCommand.TYPE});
    }
}

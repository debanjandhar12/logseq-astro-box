import {QueuedChatCommand} from "./QueuedChatCommand";

/** Clears the complete AI Chat composer draft. */
export class ClearComposerCommand extends QueuedChatCommand {
    static readonly TYPE = "clear-composer";

    constructor() {
        super({type: ClearComposerCommand.TYPE});
    }
}

import {QueuedChatCommand} from "./QueuedChatCommand";

/** Replaces the AI Chat composer text without sending it. */
export class SetComposerTextCommand extends QueuedChatCommand {
    static readonly TYPE = "set-composer-text";

    constructor(text: string) {
        super({
            type: SetComposerTextCommand.TYPE,
            payload: {text}
        });
    }
}

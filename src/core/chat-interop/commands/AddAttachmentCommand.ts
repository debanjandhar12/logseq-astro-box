import type {CreateAttachment} from "@assistant-ui/react";
import {QueuedChatCommand} from "./QueuedChatCommand";

/** Adds a Logseq entity by UUID or a prepared attachment to the AI Chat composer. */
export class AddAttachmentCommand extends QueuedChatCommand {
    static readonly TYPE = "add-attachment";

    constructor(source: string | CreateAttachment) {
        super({
            type: AddAttachmentCommand.TYPE,
            payload: typeof source === "string" ? {uuid: source} : {attachment: source}
        });
    }
}

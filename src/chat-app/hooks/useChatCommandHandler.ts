import type {AssistantClient} from "@assistant-ui/react";
import {useEffect} from "react";
import type {ChatRuntimeCommand} from "../../core/chat-interop";
import {
    AddAttachmentCommand,
    ChatInteropCommandQueue,
    ClearComposerCommand,
    NewThreadCommand,
    SendComposerCommand,
    SetComposerTextCommand
} from "../../core/chat-interop";
import {createLogseqAttachmentFromUuid} from "../runtime/LogseqAttachmentAdapter";

export function useChatCommandHandler(aui: AssistantClient): void {
    useEffect(() => {
        return ChatInteropCommandQueue.subscribe(async (command) => {
            await executeRuntimeCommand(aui, command);
        });
    }, [aui]);
}

async function executeRuntimeCommand(
    aui: AssistantClient,
    command: ChatRuntimeCommand
): Promise<void> {
    if (command.type === NewThreadCommand.TYPE) {
        await aui.threads().switchToNewThread();
        return;
    }

    if (command.type === ClearComposerCommand.TYPE) {
        aui.composer().reset();
        return;
    }

    if (command.type === AddAttachmentCommand.TYPE) {
        const {payload} = command;
        try {
            const attachment =
                "attachment" in payload
                    ? payload.attachment
                    : await createLogseqAttachmentFromUuid(payload.uuid);
            await aui.composer().addAttachment(attachment);
        } catch (error) {
            await logseq.UI.showMsg("Could not add the attachment to AI Chat.", "error");
            throw error;
        }
        return;
    }

    if (command.type === SetComposerTextCommand.TYPE) {
        aui.composer().setText(command.payload.text);
        return;
    }

    if (command.type === SendComposerCommand.TYPE) {
        aui.composer().send();
    }
}

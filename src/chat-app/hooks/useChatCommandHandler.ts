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
import {logger} from "../../logger";
import {
    createLogseqAttachmentFromUuid,
    createPdfHighlightAttachment
} from "../runtime/LogseqAttachmentAdapter";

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
    try {
        if (command.type === "invoke-pdf-highlight-command") {
            const {highlight, prompt, newThread, autoSend} = command.payload;
            const attachment = await createPdfHighlightAttachment(highlight);
            if (!attachment) {
                await logseq.UI.showMsg(
                    "Could not determine the source PDF for this highlight.",
                    "warning"
                );
                return;
            }

            // Keep this invocation together so a failed attachment never leads to auto-send.
            if (newThread) await aui.threads().switchToNewThread();
            const composer = aui.composer();
            if (newThread) composer.reset();
            await composer.addAttachment(attachment);
            if (prompt) composer.setText(prompt);
            if (autoSend) composer.send();
            return;
        }

        if (command.type === NewThreadCommand.TYPE) {
            await aui.threads().switchToNewThread();
            return;
        }

        if (command.type === ClearComposerCommand.TYPE) {
            aui.composer().reset();
            return;
        }

        if (command.type === AddAttachmentCommand.TYPE) {
            await aui
                .composer()
                .addAttachment(await createLogseqAttachmentFromUuid(command.payload.uuid));
            return;
        }

        if (command.type === SetComposerTextCommand.TYPE) {
            aui.composer().setText(command.payload.text);
            return;
        }

        if (command.type === SendComposerCommand.TYPE) {
            aui.composer().send();
        }
    } catch (error) {
        logger.error("Failed to execute AI Chat runtime command", error);
        if (command.type === "invoke-pdf-highlight-command") {
            await logseq.UI.showMsg("Could not add the PDF highlight to AI Chat.", "error");
        }
    }
}

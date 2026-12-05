import {createPdfHighlightAttachment} from "../../chat-app/runtime/LogseqAttachmentAdapter";
import {
    AddAttachmentCommand,
    ClearComposerCommand,
    NewThreadCommand,
    OpenAIChatCommand,
    QueuedChatCommand,
    SendComposerCommand,
    SetComposerTextCommand
} from "../chat-interop";
import {renderCommandFileTemplate} from "../command-parser";
import type {CommandFileData} from "../stores/command-file-store/types";
import type {CommandInvocationContext, UserCommand} from "./types";

export function createUserCommand(
    commandFile: CommandFileData,
    context: CommandInvocationContext
): UserCommand {
    return {
        name: commandFile.name,
        builtInCommand: commandFile.builtInCommand === true,
        execute: async () => {
            // Prepare the prompt and any selection before changing the composer.
            const prompt = (await renderCommandFileTemplate(commandFile.content)).trim();
            let addAttachment = "uuid" in context ? new AddAttachmentCommand(context.uuid) : null;
            if ("pdfHighlight" in context && context.pdfHighlight) {
                const attachment = await createPdfHighlightAttachment(context.pdfHighlight);
                if (!attachment) {
                    await logseq.UI.showMsg(
                        "Could not determine the source PDF for this highlight.",
                        "warning"
                    );
                    return;
                }
                addAttachment = new AddAttachmentCommand(attachment);
            }

            QueuedChatCommand.enqueueAll([
                ...(commandFile.commandInvokeInNewThread
                    ? [new NewThreadCommand(), new ClearComposerCommand()]
                    : []),
                ...(addAttachment ? [addAttachment] : []),
                ...(prompt ? [new SetComposerTextCommand(prompt)] : []),
                ...(commandFile.commandAutoSend === true ? [new SendComposerCommand()] : [])
            ]);
            await new OpenAIChatCommand().execute();
        }
    };
}

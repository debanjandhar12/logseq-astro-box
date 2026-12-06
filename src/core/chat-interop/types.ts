import type {CreateAttachment} from "@assistant-ui/react";

export interface ChatCommand {
    execute(): Promise<void>;
}

export interface PdfHighlightAttachmentInput {
    highlightBlockUuid: string | null;
    assetBlockUuid: string | null;
    pageNumber: number | null;
    label: string | null;
    pdfUrl: string | null;
    imageAssetId?: number;
}

export type ChatRuntimeCommand =
    | {type: "new-thread"}
    | {type: "clear-composer"}
    | {type: "send-composer"}
    | {type: "add-attachment"; payload: {uuid: string} | {attachment: CreateAttachment}}
    | {type: "set-composer-text"; payload: {text: string}};

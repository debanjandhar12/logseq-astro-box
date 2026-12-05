export interface ChatCommand {
    execute(): Promise<void>;
}

export interface PdfHighlightAttachmentInput {
    highlightBlockUuid: string | null;
    assetBlockUuid: string | null;
    pageNumber: number | null;
    label: string | null;
    pdfUrl: string | null;
}

export type ChatRuntimeCommand =
    | {type: "new-thread"}
    | {type: "clear-composer"}
    | {type: "send-composer"}
    | {type: "add-attachment"; payload: {uuid: string}}
    | {type: "set-composer-text"; payload: {text: string}}
    | {
          type: "invoke-pdf-highlight-command";
          payload: {
              highlight: PdfHighlightAttachmentInput;
              prompt: string;
              newThread: boolean;
              autoSend: boolean;
          };
      };

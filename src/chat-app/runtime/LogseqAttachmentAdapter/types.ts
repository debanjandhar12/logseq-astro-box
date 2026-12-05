import type {CreateAttachment} from "@assistant-ui/react";
import type {BlockEntity, PageEntity} from "@logseq/libs/dist/LSPlugin";
import type {LOGSEQ_ATTACHMENT_TYPES} from "./constants";

export type LogseqEntity = BlockEntity | PageEntity;

export type PdfHighlightAttachment = CreateAttachment & {
    id: string;
    type: typeof LOGSEQ_ATTACHMENT_TYPES.pdfHighlight;
};

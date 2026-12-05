export const LOGSEQ_ATTACHMENT_CONTENT_TYPE = "application/vnd.logseq.attachment+json";
export const PDF_HIGHLIGHT_SELECTION_ID_PREFIX = "pdf-highlight-selection:";

export const LOGSEQ_ATTACHMENT_TYPES = {
    block: "logseq-block",
    page: "logseq-page",
    propertyPage: "logseq-property-page",
    tagPage: "logseq-tag-page",
    pdf: "logseq-pdf",
    pdfHighlight: "logseq-pdf-highlight"
} as const;

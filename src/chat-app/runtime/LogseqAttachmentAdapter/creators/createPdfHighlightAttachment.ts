import type {BlockEntity} from "@logseq/libs/dist/LSPlugin";
import type {PdfHighlightAttachmentInput} from "src/core/chat-interop";
import {
    getPdfHighlightProperty,
    isPdfHighlightBlock,
    PDF_HIGHLIGHT_PROPERTIES
} from "src/core/logseq-reversible-transaction-tracker/commands/utils/isPdfHighlightBlock";
import {LogseqEditor} from "src/logseq/LogseqEditor";
import {
    LOGSEQ_ATTACHMENT_CONTENT_TYPE,
    LOGSEQ_ATTACHMENT_TYPES,
    PDF_HIGHLIGHT_SELECTION_ID_PREFIX
} from "../constants";
import type {PdfHighlightAttachment} from "../types";
import {createImageAssetAttachment} from "./createImageAssetAttachment";

export async function createPdfHighlightAttachment(
    input: PdfHighlightAttachmentInput,
    block?: BlockEntity
): Promise<PdfHighlightAttachment | null> {
    const candidate =
        block ??
        (input.highlightBlockUuid ? await logseq.Editor.getBlock(input.highlightBlockUuid) : null);
    const annotation = candidate && isPdfHighlightBlock(candidate) ? candidate : null;
    const highlightBlockUuid = annotation?.uuid ?? null;
    const assetRef = annotation && getBlockReference(annotation, PDF_HIGHLIGHT_PROPERTIES.asset);
    const assetBlockUuid =
        input.assetBlockUuid ??
        (typeof assetRef === "string"
            ? assetRef
            : assetRef != null
              ? (await logseq.Editor.getBlock(assetRef))?.uuid
              : null);
    if (!assetBlockUuid && !input.pdfUrl) return null;

    const savedPage =
        annotation && getPdfHighlightProperty(annotation, PDF_HIGHLIGHT_PROPERTIES.page);
    const pageNumber = input.pageNumber ?? (typeof savedPage === "number" ? savedPage : null);
    const savedHighlight = annotation
        ? (getPdfHighlightProperty(annotation, PDF_HIGHLIGHT_PROPERTIES.value) as
              | {content?: {text?: string}}
              | undefined)
        : undefined;
    const label =
        input.label ?? savedHighlight?.content?.text ?? annotation?.title ?? annotation?.content;

    const imageRef =
        (annotation && getBlockReference(annotation, PDF_HIGHLIGHT_PROPERTIES.image)) ??
        input.imageAssetId;
    const image =
        imageRef != null
            ? await logseq.Editor.getBlock(imageRef)
            : annotation && LogseqEditor.isImageAssetBlock(annotation)
              ? annotation
              : null;
    const imageParts = image ? (await createImageAssetAttachment(image, image.uuid)).content : [];

    return {
        id: highlightBlockUuid ?? `${PDF_HIGHLIGHT_SELECTION_ID_PREFIX}${crypto.randomUUID()}`,
        type: LOGSEQ_ATTACHMENT_TYPES.pdfHighlight,
        name: label || "PDF Highlight",
        contentType: LOGSEQ_ATTACHMENT_CONTENT_TYPE,
        content: [
            {
                type: "text",
                text: [
                    "PDF Highlight",
                    `Highlight Block UUID: ${highlightBlockUuid ?? "(no saved highlight block)"}`,
                    `PDF Asset Block UUID: ${assetBlockUuid ?? "(none)"}`,
                    ...(input.pdfUrl ? [`PDF URL: ${input.pdfUrl}`] : []),
                    `PDF Page Number: ${pageNumber ?? "(unknown)"}`,
                    `Highlight Label: ${label ?? "(none)"}`
                ].join("\n")
            },
            ...imageParts
        ]
    };
}

function getBlockReference(block: BlockEntity, property: string): string | number | null {
    const reference = getPdfHighlightProperty(block, property);
    if (typeof reference === "string" || typeof reference === "number") return reference;
    if (!reference || typeof reference !== "object") return null;

    const {uuid, id} = reference as Record<string, unknown>;
    if (typeof uuid === "string") return uuid;
    return typeof id === "number" ? id : null;
}

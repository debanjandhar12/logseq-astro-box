import type {BlockEntity, PageEntity} from "@logseq/libs/dist/LSPlugin";
import {LogseqEditor} from "../../logseq/LogseqEditor";
import {getJournalDayByPageUuid} from "../logseq-reversible-transaction-tracker/commands/utils/getJournalDayByPageUuid";
import {isFlashcardBlock} from "../logseq-reversible-transaction-tracker/commands/utils/isFlashcardBlock";
import {isMathBlock} from "../logseq-reversible-transaction-tracker/commands/utils/isMathBlock";
import {
    getPdfHighlightProperty,
    isPdfHighlightBlock,
    PDF_HIGHLIGHT_PROPERTIES
} from "../logseq-reversible-transaction-tracker/commands/utils/isPdfHighlightBlock";
import {isVideoBlock} from "../logseq-reversible-transaction-tracker/commands/utils/isVideoBlock";
import type {
    BlockCommandInvocationContext,
    BlockContextMenuInvokeLocation,
    PageCommandInvocationContext,
    PageContextMenuInvokeLocation,
    PdfHighlightCommandInvocationContext
} from "./types";

export async function classifyBlockCommandInvocationContext(
    uuid: string
): Promise<BlockCommandInvocationContext> {
    const block = await logseq.Editor.getBlock(uuid);
    if (!block) throw new Error(`Block not found: ${uuid}`);
    if (await LogseqEditor.isPageBlock(block)) {
        throw new Error(`Page entities are excluded from block command contexts: ${uuid}`);
    }

    const isPdfHighlight = isPdfHighlightBlock(block);
    return {
        source: "block-context-menu",
        locations: await classifyBlockLocations(block, isPdfHighlight),
        uuid,
        ...(isPdfHighlight && {
            pdfHighlight: {
                highlightBlockUuid: uuid,
                assetBlockUuid: null,
                pageNumber: null,
                label: null,
                pdfUrl: null
            }
        })
    };
}

export async function classifyPageCommandInvocationContext(
    pageName: string
): Promise<PageCommandInvocationContext> {
    const page = await logseq.Editor.getPage(pageName);
    if (!page?.uuid) throw new Error(`Page not found: ${pageName}`);

    return {
        source: "page-context-menu",
        locations: [await classifyPageLocation(page)],
        uuid: page.uuid
    };
}

/** The installed SDK uses a generic hook type for the highlight callback. */
interface PdfHighlightContextMenuEvent {
    pdfUuid?: string;
    pdfUrl?: string;
    highlightBlockUuid?: string;
    pageNumber?: number;
    content?: {text?: string};
}

export function classifyPdfHighlightCommandInvocationContext(
    event: PdfHighlightContextMenuEvent
): PdfHighlightCommandInvocationContext {
    return {
        source: "pdf-context-menu",
        locations: ["Pdf Context Menu/Pdf Highlight"],
        pdfHighlight: {
            highlightBlockUuid: event.highlightBlockUuid ?? null,
            assetBlockUuid: event.pdfUuid ?? null,
            pageNumber: event.pageNumber ?? null,
            label: event.content?.text ?? null,
            pdfUrl: event.pdfUrl ?? null
        }
    };
}

async function classifyBlockLocations(
    block: BlockEntity,
    isPdfHighlight: boolean
): Promise<BlockContextMenuInvokeLocation[]> {
    const locations: BlockContextMenuInvokeLocation[] = [];
    if (
        LogseqEditor.isImageAssetBlock(block) ||
        (isPdfHighlight && getPdfHighlightProperty(block, PDF_HIGHLIGHT_PROPERTIES.image) != null)
    ) {
        locations.push("Block Context Menu/Image");
    } else if (LogseqEditor.isPdfAssetBlock(block)) locations.push("Block Context Menu/Pdf");
    else if (isVideoBlock(block)) locations.push("Block Context Menu/Video");
    else if (await isMathBlock(block)) locations.push("Block Context Menu/Math");

    if (isPdfHighlight) locations.push("Block Context Menu/Pdf Highlight");
    if (await isFlashcardBlock(block)) locations.push("Block Context Menu/Flashcard");
    if (locations.length === 0) locations.push("Block Context Menu/Other Blocks");
    return locations;
}

async function classifyPageLocation(page: PageEntity): Promise<PageContextMenuInvokeLocation> {
    if (await LogseqEditor.isTagBlock(page)) return "Page Context Menu/Tag";
    if (await LogseqEditor.isPropertyBlock(page)) return "Page Context Menu/Property";
    if ((await getJournalDayByPageUuid(page.uuid)) !== null) {
        return "Page Context Menu/Journal";
    }
    return "Page Context Menu/Other Pages";
}

import type {BlockEntity} from "@logseq/libs/dist/LSPlugin";

export const PDF_HIGHLIGHT_PROPERTIES = {
    asset: ":logseq.property/asset",
    page: ":logseq.property.pdf/hl-page",
    value: ":logseq.property.pdf/hl-value",
    image: ":logseq.property.pdf/hl-image"
} as const;

export function getPdfHighlightProperty(block: BlockEntity, property: string): unknown {
    return block[property] ?? block.properties?.[property];
}

export function isPdfHighlightBlock(block: BlockEntity): boolean {
    return (
        getPdfHighlightProperty(block, ":logseq.property/ls-type") === "annotation" &&
        [
            PDF_HIGHLIGHT_PROPERTIES.page,
            PDF_HIGHLIGHT_PROPERTIES.value,
            PDF_HIGHLIGHT_PROPERTIES.image
        ].some((property) => getPdfHighlightProperty(block, property) != null)
    );
}

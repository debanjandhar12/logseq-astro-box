import type {PdfHighlightAttachmentInput} from "../chat-interop";
import type {
    BLOCK_CONTEXT_MENU_INVOKE_LOCATIONS,
    PAGE_CONTEXT_MENU_INVOKE_LOCATIONS,
    PDF_CONTEXT_MENU_INVOKE_LOCATIONS
} from "../command-parser";

export type BlockContextMenuInvokeLocation = (typeof BLOCK_CONTEXT_MENU_INVOKE_LOCATIONS)[number];

export type PageContextMenuInvokeLocation = (typeof PAGE_CONTEXT_MENU_INVOKE_LOCATIONS)[number];

/** The installed SDK uses a generic hook type for the highlight callback. */
export interface PdfHighlightContextMenuEvent {
    pdfUuid?: string;
    pdfUrl?: string;
    highlightBlockUuid?: string;
    pageNumber?: number;
    content?: {text?: string; image?: number};
}

export interface BlockCommandInvocationContext {
    source: "block-context-menu";
    locations: BlockContextMenuInvokeLocation[];
    uuid: string;
    pdfHighlight?: PdfHighlightAttachmentInput;
}

export interface PageCommandInvocationContext {
    source: "page-context-menu";
    locations: [PageContextMenuInvokeLocation];
    uuid: string;
}

export interface PdfHighlightCommandInvocationContext {
    source: "pdf-context-menu";
    locations: [(typeof PDF_CONTEXT_MENU_INVOKE_LOCATIONS)[number]];
    pdfHighlight: PdfHighlightAttachmentInput;
}

export interface SlashCommandInvocationContext {
    source: "block-slash-command";
    locations: ["Block Slash Command"];
    uuid: string;
}

export interface CommandCenterInvocationContext {
    source: "command-center";
    locations: ["Logseq Command Center"];
}

/** Invocation contexts that are routed through the plugin's own command palette. */
export type ContextMenuCommandInvocationContext =
    | BlockCommandInvocationContext
    | PageCommandInvocationContext
    | PdfHighlightCommandInvocationContext;

/** Every route capable of invoking a user command. */
export type CommandInvocationContext =
    | ContextMenuCommandInvocationContext
    | SlashCommandInvocationContext
    | CommandCenterInvocationContext;

/** A stored command bound to the invocation context against which it will run. */
export interface UserCommand {
    name: string;
    builtInCommand: boolean;
    execute(): Promise<void>;
}

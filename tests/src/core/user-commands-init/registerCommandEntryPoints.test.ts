import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {ChatInteropCommandQueue, OpenAIChatCommand} from "../../../../src/core/chat-interop";
import * as commandParser from "../../../../src/core/command-parser";
import {CommandFileStore} from "../../../../src/core/stores/command-file-store/CommandFileStore";
import type {
    CommandFileData,
    CommandInvokeLocation
} from "../../../../src/core/stores/command-file-store/types";

const {showPaletteMock} = vi.hoisted(() => ({showPaletteMock: vi.fn()}));

vi.mock("../../../../src/ui/launchers/showAICommandPaletteModal", () => ({
    showAICommandPaletteModal: showPaletteMock
}));

import {registerUserCommandEntryPoints} from "../../../../src/core/user-commands-init/registerCommandEntryPoints";

function commandFile(
    invokeLocations: CommandInvokeLocation[],
    overrides: Partial<CommandFileData> = {}
): CommandFileData {
    return {
        name: "Summarize",
        invokeLocations,
        userInvocable: true,
        commandInvokeInNewThread: false,
        commandAutoSend: false,
        commandAppearSeparatelyInContextMenu: false,
        content: `---\nname: Summarize\ninvoke-location:\n${invokeLocations.map((location) => `  - ${location}`).join("\n")}\n---\nSummarize`,
        ...overrides
    };
}

describe("registerCommandEntryPoints", () => {
    const registerBlockContextMenuItem = vi.fn();
    const registerPageMenuItem = vi.fn();
    const registerHighlightContextMenuItem = vi.fn();
    const registerCommandPalette = vi.fn();
    const registerSlashCommand = vi.fn();
    const showMsg = vi.fn();

    beforeEach(() => {
        vi.stubGlobal("logseq", {
            baseInfo: {id: `test-plugin-${crypto.randomUUID()}`},
            App: {registerCommandPalette, registerPageMenuItem},
            Editor: {
                registerBlockContextMenuItem,
                registerHighlightContextMenuItem,
                registerSlashCommand
            },
            UI: {showMsg}
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        registerBlockContextMenuItem.mockReset();
        registerPageMenuItem.mockReset();
        registerHighlightContextMenuItem.mockReset();
        registerCommandPalette.mockReset();
        registerSlashCommand.mockReset();
        showMsg.mockReset();
        showPaletteMock.mockReset();
    });

    test("registers context-menu and enabled direct entry points", async () => {
        vi.spyOn(CommandFileStore, "getAllCommandFiles").mockResolvedValue([
            commandFile(["Logseq Command Center", "Block Slash Command"])
        ]);

        await registerUserCommandEntryPoints();

        expect(registerBlockContextMenuItem).toHaveBeenCalledWith(
            "Invoke AI Command",
            expect.any(Function)
        );
        expect(registerPageMenuItem).toHaveBeenCalledWith(
            "Invoke AI Command",
            expect.any(Function)
        );
        expect(registerHighlightContextMenuItem).toHaveBeenCalledWith(
            "Invoke AI Command",
            expect.any(Function)
        );
        expect(registerCommandPalette).toHaveBeenCalledWith(
            expect.objectContaining({label: "Summarize"}),
            expect.any(Function)
        );
        expect(registerSlashCommand).toHaveBeenCalledWith("Summarize", expect.any(Function));
    });

    test("registers opted-in commands as separate block, page, and highlight menu items", async () => {
        vi.spyOn(CommandFileStore, "getAllCommandFiles").mockResolvedValue([
            commandFile(
                [
                    "Block Context Menu/Other Blocks",
                    "Page Context Menu/Other Pages",
                    "Pdf Context Menu/Pdf Highlight"
                ],
                {name: "Add to Chat", commandAppearSeparatelyInContextMenu: true}
            )
        ]);

        await registerUserCommandEntryPoints();

        expect(registerBlockContextMenuItem).toHaveBeenCalledWith(
            "Add to Chat",
            expect.any(Function)
        );
        expect(registerPageMenuItem).toHaveBeenCalledWith("Add to Chat", expect.any(Function));
        expect(registerHighlightContextMenuItem).toHaveBeenCalledWith(
            "Add to Chat",
            expect.any(Function)
        );
    });

    test.each([
        false,
        true
    ])("queues a PDF selection with standalone registration: %s", async (separate) => {
        const pdfUrl = "https://example.com/paper.pdf?token=abc123";
        vi.spyOn(CommandFileStore, "getAllCommandFiles").mockResolvedValue([
            commandFile(["Pdf Context Menu/Pdf Highlight"], {
                commandAppearSeparatelyInContextMenu: separate,
                commandAutoSend: true
            }),
            commandFile(["Block Context Menu/Pdf Highlight"], {name: "Saved highlights only"})
        ]);
        showPaletteMock.mockImplementation(async ([command]) => command);
        vi.spyOn(commandParser, "renderCommandFileTemplate").mockResolvedValue("Summarize");
        vi.spyOn(OpenAIChatCommand.prototype, "execute").mockResolvedValue();
        const enqueue = vi
            .spyOn(ChatInteropCommandQueue, "enqueueBatch")
            .mockImplementation(() => {});

        await registerUserCommandEntryPoints();
        const [, invoke] = registerHighlightContextMenuItem.mock.calls.find(
            ([name]) => name === (separate ? "Summarize" : "Invoke AI Command")
        )!;
        await invoke({pdfUrl, content: {text: "An excerpt"}, pageNumber: 7});

        if (separate) expect(showPaletteMock).not.toHaveBeenCalled();
        else
            expect(showPaletteMock).toHaveBeenCalledWith([
                expect.objectContaining({name: "Summarize"})
            ]);
        expect(enqueue).toHaveBeenCalledExactlyOnceWith([
            {
                type: "add-attachment",
                payload: {
                    attachment: expect.objectContaining({
                        name: "An excerpt",
                        type: "logseq-pdf-highlight",
                        content: [
                            {type: "text", text: expect.stringContaining(`PDF URL: ${pdfUrl}`)}
                        ]
                    })
                }
            },
            {type: "set-composer-text", payload: {text: "Summarize"}},
            {type: "send-composer"}
        ]);
    });

    test("warns before queuing any chat operations when a PDF selection has no source", async () => {
        vi.spyOn(CommandFileStore, "getAllCommandFiles").mockResolvedValue([
            commandFile(["Pdf Context Menu/Pdf Highlight"], {
                commandAppearSeparatelyInContextMenu: true,
                commandInvokeInNewThread: true,
                commandAutoSend: true
            })
        ]);
        vi.spyOn(commandParser, "renderCommandFileTemplate").mockResolvedValue("Summarize");
        const openChat = vi.spyOn(OpenAIChatCommand.prototype, "execute").mockResolvedValue();
        const enqueue = vi
            .spyOn(ChatInteropCommandQueue, "enqueueBatch")
            .mockImplementation(() => {});

        await registerUserCommandEntryPoints();
        const [, invoke] = registerHighlightContextMenuItem.mock.calls.find(
            ([name]) => name === "Summarize"
        )!;
        await invoke({content: {text: "An excerpt"}, pageNumber: 7});

        expect(showMsg).toHaveBeenCalledWith(
            "Could not determine the source PDF for this highlight.",
            "warning"
        );
        expect(enqueue).not.toHaveBeenCalled();
        expect(openChat).not.toHaveBeenCalled();
    });
});

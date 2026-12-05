# assistant-ui dependency upgrade report

Checked against the npm `latest` dist-tags on **5 December 2026**. This report covers the assistant-ui package family and `assistant-stream`, not every Vercel AI SDK provider package. Current versions are exact pins in [`package.json`](package.json) and match the root lockfile. The changes below are selected highlights, not a complete changelog.

## Version comparison

| Package | Current | Latest |
| --- | --- | --- |
| `@assistant-ui/core` | `0.2.21` | `0.3.38` |
| `@assistant-ui/react` | `0.14.27` | `0.15.38` |
| `@assistant-ui/react-ai-sdk` | `1.3.41` | `1.4.25` |
| `@assistant-ui/react-devtools` | `1.2.9` | `1.2.28` |
| `@assistant-ui/react-markdown` | `0.14.6` | `0.14.26` |
| `assistant-stream` | `0.3.26` | `0.3.59` |

## Important upgrade impacts

1. **Removed runtime hook.** React 0.15 removes `useAssistantRuntime`, which this project uses in four chat-app files. For example, [`useStopThread.ts`](src/chat-app/hooks/useStopThread.ts) uses it to access a runtime by thread ID. Migrate and verify each call site; replacing the import alone is insufficient. See the [v0.15 migration guide](https://www.assistant-ui.com/docs/migrations/v0-15.md).
2. **AI SDK peer requirement.** `@assistant-ui/react-ai-sdk@1.4.25` declares `ai: ^7.0.101` as a peer. The project pins `ai` to `7.0.50` in both [`package.json`](package.json) and the overrides in [`pnpm-workspace.yaml`](pnpm-workspace.yaml). The project is already on AI SDK 7; this is not a v6-to-v7 migration. The existing adapter version `1.3.41` had already switched to v7.
3. **Runtime and history require behavioral testing.** The project has a custom LocalRuntime bridge, thread-list and history adapters, persisted assistant-ui structures, and unstable API dependencies. The detailed analysis below separates observed code behavior from upgrade risks that have not yet been tested.

## Changes by package

### `@assistant-ui/react`: 0.14.27 to 0.15.38

- The v0.15 release removes legacy runtime hooks, including `useAssistantRuntime`, in favor of `useAui` and `useAuiState`.
- Scope accessors are moving from calls to properties: for example, `aui.thread()` becomes `aui.thread`. Calls still work but are deprecated. This pattern appears throughout [`src/chat-app`](src/chat-app).
- The `useAui({...})` extension overload and `<AuiProvider value={...}>` are deprecated in favor of provider configuration using `AuiConfig`. [`AppContent.tsx`](src/chat-app/components/AppContent.tsx) uses both older forms.
- Primitive `components` props remain supported but deprecated; children render functions are the replacement. Their removal is not a prerequisite of upgrading to v0.15.
- Later releases fix attachment selection across thread switches, composer focus and scrolling, accessibility, and streamed text. They also add composer text-change events and voice adapters.

Sources: [v0.15 migration guide](https://www.assistant-ui.com/docs/migrations/v0-15.md), [React changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/react/CHANGELOG.md).

### `@assistant-ui/core`: 0.2.21 to 0.3.38

This crosses a minor version in a `0.x` package and should be treated as potentially breaking.

- Provider-executed calls are marked so upstream frontend execution can skip them; disabled frontend tools are rejected instead of executed.
- Late results from non-streaming adapters are ignored after cancellation.
- Failed repository imports now leave the repository unchanged. Conversion and history readers have additional message and attachment validation.
- There are fixes for thread initialization, queued mutations, and stopping frontend tools after switching threads.

These changes are particularly relevant to the custom model adapter, persistence, and stop-run logic, but their exact effect on this project requires testing.

Source: [core changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/core/CHANGELOG.md).

### `@assistant-ui/react-ai-sdk`: 1.3.41 to 1.4.25

- The `1.4` line formally targets AI SDK 7. From `1.4.13`, `ai` is a peer dependency, with a minimum of `7.0.101` in the latest release.
- Since `1.4.6`, the package re-exports `@assistant-ui/ai-sdk`; upstream says existing imports continue to work.
- Changes include fixes for base64 file and image handling, image media-type detection, audio parts, approval persistence, and history persistence.
- An experimental message queue was added to AI SDK runtimes.

The project uses `frontendTools` and a token-usage helper from this package, but it uses its own LocalRuntime bridge rather than the standard AI SDK chat runtime. Runtime-specific features and fixes should not automatically be assumed to apply to its custom conversion and execution code.

Source: [react-ai-sdk changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/react-ai-sdk/CHANGELOG.md).

### `assistant-stream`: 0.3.26 to 0.3.59

- Upstream frontend tool execution skips provider-executed calls and prevents disabled tools from running.
- Fixes cover tool approvals, cancellation, tool-result association, and streamed-part ordering.
- Decoding streams with many open parts is faster. Upstream notes that chunks from different parts ready in the same tick may interleave differently, while each part retains its own ordering.
- Errors carrying `code` or `severity` can use a newer object frame that older clients cannot read. This matters if those frames are exchanged with independently versioned clients or servers.

The project directly uses stream types, `ToolResponse`, tool-schema conversion, and `createAssistantStream`; test the custom tool executor rather than assuming upstream execution changes apply to it.

Source: [assistant-stream changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/assistant-stream/CHANGELOG.md).

### `@assistant-ui/react-markdown`: 0.14.6 to 0.14.26

- Fixes include display math in lists and blockquotes, math delimiters inside code, and syntax-language detection.
- Fenced code blocks refresh when renderer overrides change; streaming and preprocessing performance also improve.
- The latest release requires `@assistant-ui/react: ^0.15.0`, so upgrade it alongside React.

The project's Markdown renderer is in [`src/shadcn/assistant-ui/markdown-text.tsx`](src/shadcn/assistant-ui/markdown-text.tsx). Source: [react-markdown changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/react-markdown/CHANGELOG.md).

### `@assistant-ui/react-devtools`: 1.2.9 to 1.2.28

- Better inspection of errors, circular and unusual values, arrays, and archived-only thread lists; fixes to activity selection and time-to-first-token reporting.
- `DevToolsModal` is correctly hidden in production Vite builds even without a browser `process` global. The project uses `DevToolsPanel` in [`ThreadTopToolBar.tsx`](src/chat-app/components/ThreadTopToolBar.tsx), so the modal-specific fix should not be assumed to change that panel.
- The latest release requires `@assistant-ui/react: ^0.15.0`.

Source: [react-devtools changelog](https://github.com/assistant-ui/assistant-ui/blob/main/packages/react-devtools/CHANGELOG.md).

## Deeper analysis: runtime and stored-history compatibility

### Current data flow

1. [`ThreadBoundLocalAISDKRuntimeProvider.tsx`](src/chat-app/runtime/ThreadBoundLocalAISDKRuntimeProvider.tsx) creates a remote thread-list runtime backed by `LocalThreadListAdapter`. For each selected thread, [`useThreadBoundLocalAISDKChat.ts`](src/chat-app/runtime/useThreadBoundLocalAISDKChat.ts) creates a local runtime with a thread-specific history adapter, attachment adapters, and a custom model adapter.
2. [`ThreadStore`](src/core/stores/thread-store/ThreadStore.ts) reads and writes thread records as JSON in the Logseq plugin storage `thread` group. The stored `exportedMessageRepository` is directly typed as assistant-ui's `ExportedMessageRepository`; records have `remoteId`, status, custom timestamps and creator version, but no explicit repository schema version or migration step. JSON is parsed and cast, not schema-validated by `ThreadStore`.
3. [`LocalThreadHistoryAdapter`](src/chat-app/runtime/LocalThreadHistoryAdapter.ts) loads that repository, potentially repairs it and **saves the repair during load**, then returns it to LocalRuntime. On append it replaces a message by ID or adds it, sets `headId` to the appended message ID, and saves the record. Updates are serialized per thread within the plugin instance.
4. [`runLocalAISDKChatModel.ts`](src/chat-app/runtime/LocalChatModelAdapter/runLocalAISDKChatModel.ts) converts assistant-ui messages to AI SDK messages, calls `streamText`, yields assistant-ui content and statuses, and executes frontend tools through project-owned code. [`withRoundtripPersistence.ts`](src/chat-app/runtime/withRoundtripPersistence.ts) additionally persists a nonterminal assistant message after a model roundtrip.

### Findings and risks

#### 1. Existing conversation data and branch structure — high priority

**Observed:** The stored repository contains assistant-ui message items, parent IDs and `headId` directly. The adapter assumes message IDs are stable and makes the most recently appended item the head. Stop and artifact-handling code also exports, edits and imports repositories by message and tool-call ID. There is no project-defined schema version or conversion boundary for this repository.

**Upstream evidence:** [`MessageRepository.import` was changed](https://github.com/assistant-ui/assistant-ui/pull/10593) to validate before clearing the current repository, including missing parents or heads. Other upstream changes validate or filter malformed message and attachment parts ([conversion validation](https://github.com/assistant-ui/assistant-ui/pull/10594)). That does **not** establish that every valid existing project record is incompatible, nor that the project's custom history path invokes every upstream reader mentioned in that change.

**Risk:** A changed repository contract, validation rule, item order, or append timing could reject a history, alter which branch is selected, or lose message parts or metadata without a compile error. A successful JSON parse alone does not demonstrate that the new runtime can import and round-trip the record. Once a repaired or appended record is saved, downgrading may also need compatibility testing.

**Check:** On copies of real records, import histories with edits/regenerations and multiple branches; export and compare IDs, parents, head, roles, content, tool results, artifacts, approvals, and metadata. Continue each branch, reload, switch branches, and verify the active head and all other branches remain intact. Test both new-version reads of old records and old-version reads of newly saved records if rollback is required. Back up thread storage before upgrade experiments.

#### 2. Recovery runs on load and can persist changes — high priority

**Observed:** [`recoverInterruptedMessagesDuringThreadLoad.ts`](src/chat-app/runtime/thread-run/recoverInterruptedMessagesDuringThreadLoad.ts) scans every stored message, including inactive branches. It treats `running` and most `requires-action` statuses as interrupted. It terminalizes automatic unresolved calls, preserves pending human calls and approvals according to their current fields, and may change the message status. [`LocalThreadHistoryAdapter.load`](src/chat-app/runtime/LocalThreadHistoryAdapter.ts) immediately saves a changed repository.

**Risk:** If the upgraded runtime changes status or approval semantics while retaining a compatible type shape, a legitimately resumable or human-action message could be misclassified and permanently rewritten. Conversely, an interrupted call might remain pending. This is a risk to investigate, **not a demonstrated incompatibility**. The project's load-time repair is its own code; upstream Cloud recovery behavior should not be presumed to replace it.

**Check:** Use copied fixtures covering running text, automatic calls, human calls, pending/approved/cancelled approvals, mixed automatic and human siblings, inactive branches, and `requires-action` with `interrupt`. Inspect the actual storage write after first load and after a second load for idempotency. Confirm a pending human action still accepts its result and continues the model turn.

#### 3. Tool execution is custom, so upstream safeguards may not apply — high priority

**Observed:** The bridge distinguishes `part.providerExecuted`, retains that marker on generated tool-call parts, and excludes those calls from its frontend plan. It separately plans and invokes frontend tools via [`frontend-tool-planner.ts`](src/chat-app/runtime/LocalChatModelAdapter/frontend-tool-planner.ts), [`frontend-tool-executor.ts`](src/chat-app/runtime/LocalChatModelAdapter/frontend-tool-executor.ts), and [`tool-execution.ts`](src/chat-app/runtime/LocalChatModelAdapter/tool-execution.ts). Human tools create a boundary that blocks later automatic calls. The planner and direct `tool.execute(...)` call do not themselves check `tool.disabled`.

**Upstream evidence:** Newer upstream code skips provider-owned calls ([#10597](https://github.com/assistant-ui/assistant-ui/pull/10597)) and rejects disabled tools ([#10578](https://github.com/assistant-ui/assistant-ui/pull/10578)). These safeguards concern upstream execution paths; they should **not** be credited automatically to the project's direct invocation path. Whether disabled tools can reach this custom planner depends on the tool registry and context at runtime and has not been established here.

**Risk:** A change in when LocalRuntime executes or resumes pending tools could interact with the custom executor, potentially causing duplicate execution, incorrect continuation, or a call remaining unresolved. This matters for tools that mutate Logseq. The disabled-tool behavior is an existing custom-path concern to verify during the upgrade, not proof that the upgrade introduces it.

**Check:** Assert exactly-once execution and persisted results for provider-native, frontend, unknown, disabled, failing, and human-gated calls, including multiple calls in one turn and cancellation during execution. Verify `providerExecuted`, `result`, `isError`, `artifact`, and `modelContent` survive runtime export, storage reload, and continuation. Specifically test that a provider and frontend tool sharing a name cannot both run.

#### 4. Stop, roundtrip persistence, and unstable APIs — high priority

**Observed:** [`withRoundtripPersistence.ts`](src/chat-app/runtime/withRoundtripPersistence.ts) uses `unstable_getMessage` and `unstable_parentId` to persist nonterminal messages. The custom adapter also uses `unstable_getMessage` to build subsequent model context and tool context. [`stopThreadRun.ts`](src/chat-app/runtime/thread-run/stopThreadRun.ts) subscribes to `runtime.unstable_on("runEnd")`, waits for the active run to settle, imports a terminated repository, and merges target ancestry and completed tool results into storage. [`ThreadRunTracker.ts`](src/chat-app/runtime/thread-run/ThreadRunTracker.ts) tracks physical adapter runs because public `isRunning` can be false while a frontend tool is still active. `unstable_humanToolNames` is supplied to LocalRuntime.

**Risk:** Changes in these unstable API contracts, run-end timing, cancellation, yielded content merging, or history append ordering can break the project's stop and persistence invariants even if TypeScript accepts the code. In particular, the wrapper relies on the current meaning of the assistant message and parent ID at the end of a roundtrip; stop relies on `runEnd` as a persistence boundary. No such timing regression has been demonstrated in the target release.

**Check:** Run integration tests against the actual upgraded LocalRuntime, not only mocks: stop during model streaming, during a long side-effecting tool, after a tool result but before continuation, and while a human action is pending. Verify completed side effects/results and artifacts are retained, unresolved calls are terminalized as intended, no extra model step starts, and a reload shows the same terminal state. Exercise concurrent stop and append operations and inactive branches.

#### 5. Message conversion and attachments — medium/high priority

**Observed:** [`message-conversion.ts`](src/chat-app/runtime/LocalChatModelAdapter/message-conversion.ts) is project-owned: it maps text, reasoning, images, files, and tool calls to AI SDK `UIMessage` parts and adds attachment content. It currently labels image parts as `image/png`, maps tool states and `providerExecuted`, and encodes `modelContent` in an `__aui_modelContent` output wrapper. Parts not handled by its switch are not forwarded by this conversion. The reverse streaming path also constructs its own content and status objects.

**Risk:** Upstream adapter fixes for media detection or message conversion do not necessarily fix this custom mapper. An AI SDK peer upgrade or a new assistant-ui part/status shape could change what reaches the model or how tool output is reconstructed, despite successful rendering and typechecking. Existing handling of images and unsupported parts should be evaluated as current behavior, not attributed to the new release.

**Check:** Compare the actual model messages sent before and after upgrade for text, reasoning, attachments including non-PNG images and PDFs, tool successes/errors, provider tools, and tool `modelContent`. Confirm that assistant message metadata and transaction-tracker artifacts survive persistence separately from what is intentionally sent to the model. Verify source/document and other new part types explicitly if the application needs them.

#### 6. `withFormat` is an unverified extension point — medium priority

**Observed:** `LocalThreadHistoryAdapter.withFormat` ignores its supplied format adapter and casts the same object to `GenericThreadHistoryAdapter`. The application configures `useLocalRuntime`, not the standard `useChatRuntime` integration; static inspection alone does not establish whether this method is invoked by the current or upgraded execution path.

**Risk:** If a runtime starts using this extension, it could expect a different storage/message format while receiving the project repository shape. This is a conditional risk, not a confirmed current bug or upgrade break.

**Check:** Trace or instrument calls in the upgraded integration. If invoked, test the actual format-adapter contract and roundtrip before relying on the cast; implement a conversion only if required by the chosen runtime.

### Existing tests and suggested additions

Existing focused tests include [`LocalThreadHistoryAdapter.test.ts`](tests/src/chat-app/runtime/LocalThreadHistoryAdapter.test.ts), [`recoverInterruptedMessagesDuringThreadLoad.test.ts`](tests/src/chat-app/runtime/recoverInterruptedMessagesDuringThreadLoad.test.ts), [`stopThread.test.ts`](tests/src/chat-app/runtime/stopThread.test.ts), [`gracefulStop.test.ts`](tests/src/chat-app/runtime/gracefulStop.test.ts), and [`LocalAISDKChatModelAdapter.test.ts`](tests/src/chat-app/runtime/LocalChatModelAdapter/LocalAISDKChatModelAdapter.test.ts). They already cover several recovery, branch ancestry, cancellation, and provider-execution scenarios. Some tests mock assistant-ui behavior, so passing them alone cannot establish compatibility with the upgraded LocalRuntime.

Add or run real-runtime integration and browser scenarios using sanitized historical JSON fixtures created by the current version. Cover both active and inactive branches, storage writes during recovery, pending human actions, provider/frontend tool ownership, image and file roundtrips, transaction artifacts, stop timing, continuation, reload, and—if needed—rollback. Include typecheck and build, but do not treat them as substitutes for these behavioral checks.

### Verification of this report

- `npx tsc --noEmit` passed on the current dependencies.
- A focused run of the five runtime test files listed above passed one file and five tests. Four files failed during test setup because the Logseq API server was unavailable; 32 tests were skipped. This does not test the proposed package upgrades.
- Biome's `check:fix` command does not process Markdown in this project's configuration, so it could not lint or format this report.

## Suggested upgrade approach

Treat the packages as a coordinated upgrade: React, core, Markdown, devtools, stream, the AI SDK adapter, and the `ai` override have interdependencies. Back up thread storage, establish fixture-based baseline behavior on the current versions, upgrade in an isolated checkout, address confirmed API and peer requirements, and run the runtime/persistence and browser scenarios above before using the new version on real history. No migration, incompatibility, or data loss has been verified solely by this analysis.

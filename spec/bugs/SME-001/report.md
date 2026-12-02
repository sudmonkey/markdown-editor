# SME-001: Two Scroll Bars Displayed in Source Mode

## Summary

Switching from WYSIWYG mode to Source mode displays two vertical scroll bars: an inner scroll bar next to the raw Markdown text column and an outer scroll bar along the right edge of the viewport. Switching back to WYSIWYG mode displays only a single scroll bar.

## Steps to Reproduce

1. Open a Markdown document whose content exceeds the viewport height.
2. Switch from **WYSIWYG** mode to **Source** mode (via the top-bar toggle button or `Ctrl+/`).
3. Observe two vertical scroll bars: one attached to the centered Markdown `<textarea>` and another on the right edge of the editor pane.
4. Switch back to **WYSIWYG** mode and observe that only a single scroll bar is shown.

## Root Cause

In `src/editor/MarkdownEditor.tsx`, `<textarea class="source-editor">` was rendered inside `.editor-scroll` (`overflow-y: auto; padding: 36px 32px 120px`) with `min-height: calc(100vh - 180px)`:

- Because the `<textarea>` did not expand vertically with its content, documents taller than `calc(100vh - 180px)` scrolled inside the `<textarea>` itself, producing the inner scroll bar.
- The `<textarea>`'s `min-height` combined with `.editor-scroll`'s vertical padding (`156px`) and the top bar (`44px`) exceeded `100vh`, simultaneously causing `.editor-scroll` to overflow and render a second scroll bar.

## Resolution

- Moved `<textarea class="source-editor">` out of `.editor-scroll` as a direct flex sibling inside `.editor-main`, and hid `.editor-scroll` while Source mode is active (`src/editor/MarkdownEditor.tsx`).
- Updated `.source-editor` in `src/styles/editor.css` to fill `.editor-main` (`flex: 1; min-height: 0; width: 100%; overflow-y: auto; overflow-x: hidden`) with centered responsive horizontal padding (`max(32px, calc((100% - var(--editor-max-width)) / 2))`), placing the single scroll bar flush at the right edge of the viewport to match WYSIWYG mode.
- Updated `src/styles/print.css` so hidden `.editor-scroll` remains hidden when printing and `.source-editor` expands cleanly.
- Added regression assertions in `src/editor/__tests__/sourceToggle.test.tsx` verifying that `.editor-scroll` is hidden in Source mode and does not wrap the source `<textarea>`.

## Verification

- `npm test` — 4 test files, 15 tests passing.
- `npm run build` (`tsc --noEmit && vite build`) — build succeeded cleanly.

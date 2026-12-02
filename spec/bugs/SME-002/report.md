# SME-002: "Permission denied" Error When Opening New Files from ChromeOS Files App

## Summary

When Simple Markdown Editor is set as the default handler for Markdown files in ChromeOS, double-clicking a `.md` file that has never been opened by the app before displays a `"Permission denied"` toast and leaves the editor on the default blank `Untitled.md` screen instead of opening the file or asking the user to grant permission.

## Steps to Reproduce

1. Install Simple Markdown Editor as a PWA on ChromeOS and set it as the default app for `.md` files.
2. In the ChromeOS Files app, double-click a `.md` file that has never been opened by Simple Markdown Editor before.
3. Observe a `"Permission denied for <filename>"` toast and the default blank `Untitled.md` editor screen.

## Root Cause

When ChromeOS launches the PWA via `window.launchQueue`, the incoming `FileSystemFileHandle` has not been granted persistent `readwrite` permission yet (Chromium grants `read` by default or `'prompt'` depending on policy/volume), and the `launchQueue.setConsumer` callback executes **without transient user activation**.

In `src/App.tsx`, `subscribeLaunchQueue` invoked `openHandleDirectly`, which checked `queryReadWritePermission(handle)` and immediately called `requestReadWritePermission(handle)`. Because `handle.requestPermission({ mode: 'readwrite' })` requires a user gesture, Chrome threw a `SecurityError`. In `src/fs/fileSystem.ts`, `requestReadWritePermission` caught all errors and returned `'denied'`, causing the app to display `"Permission denied"` without ever prompting the user.

## Resolution

- Updated `src/fs/types.ts` and `src/fs/fileSystem.ts` to add `queryFilePermission` / `queryReadPermission` helpers and distinguish `SecurityError` as `'requires-gesture'` in `requestFilePermission` / `requestReadWritePermission` instead of falsely returning `'denied'`.
- Added `src/components/PermissionDialog.tsx`, a modal dialog prompting the user with a **Grant Permission** button (supplying the user activation Chrome requires to show its native file permission prompt) and a **Cancel** action.
- Updated `src/App.tsx` so `launchQueue` launches (`allowPrompt: false`):
  - Open the file immediately if `readwrite` or `read` permission is already `'granted'` (deferring `readwrite` permission requests to **Save** / `Ctrl+S`, where a user gesture is present).
  - Display `PermissionDialog` first whenever permission is still `'prompt'` (or reading throws `NotAllowedError`), and only display `"Permission denied for <filename>"` if the user declines the permission request (or the browser already reports both read and write as `'denied'`).
- Replaced `scrollContainerRef.current?.scrollTo({ top: 0 })` with `scrollContainerRef.current.scrollTop = 0` in `src/editor/MarkdownEditor.tsx` for consistent document loading across browsers and jsdom.
- Added integration and unit tests in `src/fs/__tests__/launchQueuePermission.test.tsx`.

## Verification

- `npm test` — 5 test files, 20 tests passing.
- `npm run build` (`tsc --noEmit && vite build`) — build succeeded cleanly.

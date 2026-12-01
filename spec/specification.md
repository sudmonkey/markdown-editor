# Simple Markdown Editor — Specification

## 1. Overview & Motivation

A minimal, Typora-inspired Markdown editor built as a Progressive Web App (PWA), primarily targeting **Chromebooks (ChromeOS)**.

Existing Markdown editors on Chromebooks generally fall into one of three categories:
- Native Linux applications, which require enabling and running the Linux container;
- Overly complex knowledge-base tools filled with irrelevant features; or
- Purely web-based tools without real local filesystem access or offline reliability.

This application fills that gap: a distraction-free, WYSIWYG Markdown editor with local file access, persistent permissions, interactive table editing, inline Mermaid diagram rendering, and full offline capability, hosted statically on **GitHub Pages**.

---

## 2. Target Platform & PWA Requirements

- **Primary target**: Chrome / ChromeOS (desktop & Chromebook installable PWA).
- **Offline-first**: Must work 100% offline once visited or installed. All application assets—including editor scripts, styles, syntax highlighting grammars, and Mermaid rendering libraries—are bundled locally and precached by a Service Worker (no runtime CDN dependencies).
- **ChromeOS Files integration**: Declares PWA `file_handlers` for `.md` and `.markdown` (`text/markdown`) and consumes `window.launchQueue` so double-clicking a Markdown file in the ChromeOS Files app opens it directly in the editor.
- **Hosting**: Deployed to a GitHub Pages project subpath (`https://<user>.github.io/<repo>/`) via GitHub Actions, with base-path-aware PWA manifest (`start_url`, `scope`, `file_handlers`, and icons).
- **Single document per window**: Follows Typora's window model—one active document per window, prompting before discarding unsaved changes. Users can open multiple Chromebook windows to edit multiple files side-by-side.

---

## 3. Editing Experience

### 3.1 WYSIWYG Mode (Default)
- True single-surface WYSIWYG editing (ProseMirror / TipTap): formatting renders immediately inline without exposing raw Markdown punctuation while editing.
- Supports standard Markdown input rules as you type:
  - Headings (`# ` through `###### `)
  - Bold (`**text**`), italic (`*text*`), strikethrough (`~~text~~`), inline code (`` `code` ``)
  - Links (`[label](url)`), with clickable link editing popover
  - Blockquotes (`> `)
  - Unordered lists (`- `, `* `) and ordered lists (`1. `)
  - Task lists (`- [ ] `, `- [x] `) with interactive checkboxes
  - Horizontal rules (`---`)
  - Fenced code blocks (```` ```lang ```` + Enter) with syntax highlighting and language selector
  - Mermaid diagrams (```` ```mermaid ```` + Enter)
- Clean, deterministic GitHub Flavored Markdown (GFM) serialization on save and mode switch.

### 3.2 Raw Source Mode (`Ctrl+/`)
- Toggle seamlessly between WYSIWYG mode and a clean monospace raw Markdown source view using `Ctrl+/` (or the top-bar toggle button).
- Edits made in raw source mode are preserved as typed until saved or switched back to WYSIWYG mode.

### 3.3 Find & Replace (`Ctrl+F` / `Ctrl+H`)
- Compact floating Find & Replace bar supporting:
  - Live match highlighting and match count (`current / total`)
  - Next / Previous navigation (`Enter` / `Shift+Enter`)
  - Case-sensitivity toggle
  - Replace and Replace All
  - Works in both WYSIWYG mode and Raw Source mode.

---

## 4. Tables

Interactive UI for creating and editing Markdown tables:

- **Insert Table**:
  - Accessible via the top bar Insert menu or `/table` slash command.
  - Interactive **row × column grid picker** (e.g., hover up to 8×8 grid) plus numeric inputs for custom dimensions.
- **Contextual Floating Table Toolbar** (appears when cursor is inside a table):
  - Add row above / Add row below
  - Add column left / Add column right
  - Remove current row
  - Remove current column
  - Column text alignment (left / center / right)
  - Remove whole table (undoable via `Ctrl+Z`)
- **Keyboard Navigation**:
  - `Tab` / `Shift+Tab` moves between cells; pressing `Tab` in the last cell appends a new row.

---

## 5. Mermaid Diagrams

- **Insertion**: Type ```` ```mermaid ```` + Enter, choose **Mermaid Diagram** from the Insert menu, or use the `/mermaid` slash command.
- **Typora-style Live Interaction**:
  - **Unfocused**: Renders inline as a crisp SVG diagram styled to match the active Light/Dark theme.
  - **Focused / Clicked**: Expands to show a monospace Mermaid source editor paired with a live-updating SVG preview.
  - **Error handling**: Syntax errors display a clear, non-destructive inline message without losing the user's code or breaking the document.
  - Clicking outside the block (or pressing `Esc`) collapses it back to the rendered SVG.
- **Offline**: Mermaid is bundled into the build and precached by the Service Worker.

---

## 6. Local Filesystem Access, Workspace & Persistence

### 6.1 File Operations & Persistent Permissions
- Built on the **File System Access API** (`showOpenFilePicker`, `showSaveFilePicker`, `showDirectoryPicker`), with a graceful download/upload fallback on unsupported browsers.
- Persists `FileSystemFileHandle` (recent files) and `FileSystemDirectoryHandle` (opened folder) in **IndexedDB**.
- On reload, checks `queryPermission({ mode: 'readwrite' })`:
  - Automatically restores access when Chrome has granted persistent permission.
  - When browser policy requires a user gesture (`'prompt'`), presents a clean one-click **Reconnect** control in the top bar / sidebar / recent files list to re-authorize seamlessly.

### 6.2 Saving & Crash Recovery
- **Manual Save (`Ctrl+S`)**: Writes directly back to the active `FileSystemFileHandle` (or prompts `Save As` for untitled documents). `Ctrl+Shift+S` triggers **Save As**.
- **Dirty Indicator**: Subtle dot next to the document title in the top bar; `beforeunload` and file-switch confirmation prompt prevent accidental data loss.
- **Automatic Draft Recovery**: Debounced snapshots of unsaved edits are automatically stored in IndexedDB. If the browser/tab closes unexpectedly, the app offers to recover the unsaved draft on next launch.

### 6.3 Optional Collapsible Sidebar (Files & Outline)
- Starts **collapsed** in single-file mode to preserve a clean canvas; toggled via the top bar or `Ctrl+Shift+L`.
- Contains two switchable tabs:
  1. **Files** (Folder Tree):
     - Open a local folder (`showDirectoryPicker`) to browse subfolders and `.md`/`.markdown` files.
     - Supported operations: browse, open file, **create new `.md` file**, and **rename `.md` file** (deliberately omits recursive folder deletion for safety and simplicity).
     - Also displays a **Recent Files** section when no folder is open.
  2. **Outline** (Table of Contents):
     - Auto-generated live list of document headings (`H1`–`H6`) indented by depth.
     - Clicking any heading smoothly scrolls the editor to that section; highlights the currently active section.

---

## 7. Images

- Renders:
  - Remote image URLs (`https://...`)
  - Inline `data:` URIs
  - Relative local paths (e.g., `./images/screenshot.png`, `assets/diagram.png`)
- **Folder Mode**: Resolves relative paths through the open `FileSystemDirectoryHandle` into managed `blob:` Object URLs (cleaned up automatically when switching documents).
- **Single-File Mode**: Because browser security does not expose a standalone file's parent folder, if a document references relative local images while no folder is open, a subtle dismissible banner prompts the user with **"Open folder to load local images"**.
- **Paste & Drag-and-Drop**:
  - When a folder is open, pasting or dropping an image saves it into an `assets/` folder relative to the active Markdown file (auto-generating a unique filename to avoid collisions) and inserts `![alt](assets/<filename>)`.
  - When no folder is open, informs the user to open a folder first (or choose a save location) rather than silently failing.

---

## 8. UI, Minimalism, Themes & Print

- **Minimal Top Bar**:
  - Sidebar toggle (Files / Outline)
  - Current filename + dirty dot
  - Compact File & Insert actions (New, Open File, Open Folder, Save, Insert Table / Mermaid)
  - Raw Source toggle (`Ctrl+/`)
  - Find button (`Ctrl+F`)
  - Theme toggle (System / Light / Dark)
- **Contextual Editing Controls**:
  - **Selection Bubble Menu**: Appears on text selection for quick Bold, Italic, Strikethrough, Inline Code, and Link formatting.
  - **Slash Command Menu (`/`)**: Type `/` at the start of a line or after whitespace to quickly insert Headings, Lists, Task List, Code Block, Table (opens grid picker), Mermaid Diagram, Quote, or Divider.
  - **Table Floating Toolbar**: Appears only when the cursor is inside a table.
- **Themes**:
  - Follows ChromeOS system preference (`prefers-color-scheme`) by default, with a manual Light / Dark / System override persisted in `localStorage`.
  - Clean Typora-inspired typography (readable ~760px centered document column, generous whitespace, crisp tables and code blocks).
- **Print / Save as PDF (`Ctrl+P`)**:
  - Dedicated `@media print` stylesheet that hides all UI chrome, sidebars, floating toolbars, and banners, rendering headings, tables, syntax-highlighted code blocks, and Mermaid SVGs cleanly for PDF export.

---

## 9. Tech Stack

- **Language & Build**: TypeScript + Vite
- **UI Framework**: React
- **WYSIWYG Engine**: TipTap (built on ProseMirror) with custom NodeViews for Mermaid diagrams and local image resolution, plus custom Markdown GFM parser/serializer (`unified` / `remark-parse` / `remark-gfm` → ProseMirror doc, and deterministic ProseMirror → GFM Markdown serializer)
- **Syntax Highlighting**: `lowlight` / `highlight.js` (bundled locally)
- **Diagrams**: `mermaid` (bundled locally, theme-synced)
- **PWA / Offline**: `vite-plugin-pwa` (Workbox precaching all build chunks)
- **Deployment**: GitHub Actions workflow deploying to GitHub Pages

---

## 10. Non-Goals (Out of Scope)

To keep the editor fast, simple, and focused:
- Cloud sync, accounts, or real-time collaboration
- In-app multi-tab document management
- LaTeX / KaTeX math rendering
- YAML frontmatter visual editing
- Recursive folder deletion or general-purpose file management
- Standalone HTML export (Print / Save as PDF covers sharing needs)

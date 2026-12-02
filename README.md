# Simple Markdown Editor
https://sudmonkey.github.io/markdown-editor/

A minimal, offline-first, Typora-inspired Markdown editor built as a Progressive Web App (PWA) for Chromebooks (ChromeOS) and desktop Chrome.

See [spec/specification.md](./spec/specification.md) for the complete product specification.

## Features

- **Typora-style WYSIWYG editing** (TipTap / ProseMirror) with Markdown input rules, selection bubble menu, `/` slash command menu, and **`Ctrl+/`** raw Markdown source toggle.
- **Interactive Tables**: insert via 8×8 grid picker (or custom rows/columns), floating contextual toolbar for adding/removing rows & columns, column alignment (left/center/right), `Tab` navigation, and deleting a whole table.
- **Inline Mermaid Diagrams**: bundled locally for offline rendering, click-to-edit code with live SVG preview, Light/Dark theme synchronization, and inline syntax error feedback.
- **Local Filesystem Access & Persistent Permissions**: opens/saves local `.md` files and folders via the File System Access API, remembers recent files and folders in IndexedDB, integrates with the ChromeOS Files app (`file_handlers`), and keeps automatic crash-recovery drafts.
- **Optional Collapsible Sidebar**: switch between the **Files** tree (browse, open, create, and rename `.md` files) and a live **Outline** table of contents.
- **Local & Remote Images**: resolves relative image paths when a folder is open and saves pasted/dropped images into an `assets/` directory.
- **Find & Replace** (`Ctrl+F` / `Ctrl+H`), **Light/Dark/System themes**, and clean **Print / Save as PDF** (`Ctrl+P`) styling.
- **100% Offline PWA**: Service Worker precaches all application and Mermaid chunks.

## Development

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` — Start local Vite dev server
- `npm test` — Run Vitest unit & TipTap integration tests
- `npm run typecheck` — Run TypeScript type checks
- `npm run build` — Build production bundle + Service Worker (`dist/`)
- `npm run preview` — Preview the production build locally

## Deploying to GitHub Pages

The repository includes [.github/workflows/deploy.yml](./.github/workflows/deploy.yml).

1. Push to the `main` branch on GitHub.
2. In your repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow automatically sets `VITE_BASE_PATH=/<repo-name>/`, runs tests, builds the PWA, and publishes to `https://<user>.github.io/<repo-name>/`.
4. Open the URL on your Chromebook in Chrome and click **Install** in the address bar to install it as an offline PWA with Files app `.md` association.

## License

Licensed under the [MIT License](./LICENSE).


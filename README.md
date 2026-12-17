# pdfmerger

A desktop app for macOS and Windows that merges PDFs. Drop in PDFs, preview their pages as thumbnails, reorder documents and pages, remove the pages you don't want, and save the result as a single PDF.

Built with [Tauri v2](https://tauri.app), React and TypeScript. It uses [pdf.js](https://mozilla.github.io/pdf.js/) for previews and [pdf-lib](https://pdf-lib.js.org) for merging.

## Development

Prerequisites: Node.js, pnpm and Rust (see [Tauri prerequisites](https://tauri.app/start/prerequisites/)).

```sh
pnpm install
pnpm tauri dev      # run the app
pnpm tauri build    # build installers locally
```

## CI

`.github/workflows/build.yml` builds a universal macOS app (`.dmg`) and Windows installers (`.msi` and NSIS `.exe`) on every push and PR, and uploads them as workflow artifacts. Pushing a `v*` tag creates a draft GitHub release with the installers attached.

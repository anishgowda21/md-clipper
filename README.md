# MD Clipper

MD Clipper is a Manifest V3 Chrome extension for turning web pages into
Markdown. Conversion happens locally in your browser; page content is not
uploaded and the extension does not send analytics.

## Features

- Copy an article, the current selection, or the full page as Markdown.
- Auto mode prioritizes a selection, then tries Readability article extraction,
  and falls back to the full page.
- Use the element picker to clip a specific region of a page.
- Convert tables, task lists, strikethrough, and fenced code blocks with
  language labels.
- Resolve relative links and recover common lazy-loaded image URLs.
- Optionally include YAML frontmatter, images, or links.
- Preview the result, see character/word/token estimates, or download it as a
  `.md` file.

Settings are stored locally in Chrome. The Auto mode selection and Readability
options control only Auto mode; the mode buttons provide explicit extraction
actions.

## Install for development

Requirements: [Bun](https://bun.sh/) and Chrome.

```sh
bun install
bun run build
```

`bun run build` builds both browsers into `dist/chrome/` and `dist/firefox/`.
Use `bun run build:chrome` or `bun run build:firefox` to build just one.
Each build also produces a zip in `dist/`. Manifests live in `manifests/`
(`base.json` plus one file per browser).

Then open `chrome://extensions`, enable **Developer mode**, choose **Load
unpacked**, and select `dist/chrome/`. After changing the source, rebuild and
reload the extension from the extensions page.

## Safari (macOS only)

Requires macOS, Xcode command line tools, and an Apple Development signing
certificate. Run `bun run build:safari`; the app is written to `dist/safari/`.
Open the app once, then enable the extension in Safari's settings.

`APP_NAME`, `BUNDLE_ID`, and `SIGN_ID` can be overridden with environment
variables.

## Development checks

```sh
bun run typecheck
bun test
bun run build
```

## Permissions

- `activeTab` and `scripting` are used to read the current page only when
  clipping is requested.
- `clipboardWrite` allows copying the generated Markdown.
- `storage` saves extension preferences locally.

## License

This project is licensed under the [MIT License](./LICENSE).
# Medium Downloader

[Public source repository](https://github.com/luisjavierjn/medium-downloader).

A free Chrome extension that saves the Medium article you are reading as a ZIP containing Markdown, local images, and supported files displayed inside the article. Ordinary links keep their original names and destinations; their targets are not downloaded, regardless of file extension. Articles stay in their original language; the extension interface is in English.

The first local version targets Chrome. The conversion and packaging modules are independent of browser APIs so Edge and Firefox adapters can be added later. Those browsers have not been validated.

## Install locally

The project builds an installable folder and a distribution ZIP. If you already have the built ZIP, extract it and select the folder containing `manifest.json`; no development tools are needed to load it.

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist/chrome` (or the extracted distribution folder).
4. Pin **Medium Downloader** from Chrome's Extensions menu.
5. Open an individual Medium article and click the extension icon.

Version 0.1.1 was submitted to Chrome Web Store on December 10, 2026; its last confirmed status is pending review. Version 0.1.2 adds Medium custom-domain recognition and is a local update, not yet submitted. See the [publication checklist](store/release-checklist.md) for the remaining owner-operated steps.

## Export an article

1. Open the full story using your normal Medium session.
2. Click the extension icon and check the title in the panel.
3. Click **Download ZIP**. Images and supported files displayed inside the article are included automatically. Named links remain clickable links to the original destinations. If Chrome asks for access to an additional displayed-resource host, allow it to include that resource.
4. Extract the downloaded ZIP before opening `article.md`. Keep the `assets` folder beside it.

Images are always attempted. Videos and interactive content become links with descriptions. Vimeo and YouTube players nested inside Medium media figures retain their original position, even when those figures have no paragraph ID. Vimeo, YouTube and native video/audio embeds are not added to resource downloads or used to request resource-host permissions. When a resource fails, its original URL remains in the Markdown, the panel reports a partial export, and the ZIP includes `export-notes.txt`.

Permission requests and export startup are owned by the background process, so Chrome can close the popup while showing a permission prompt. After permission is granted, the export runs in an offscreen extension document and continues after the popup closes or the source tab navigates. Reopen the panel to check progress. Browser shutdown, extension reload, or termination can interrupt the job; retry from the article if this happens.

```text
article-title.zip
  article.md
  assets/
    image-001.webp
    attachment-002.csv
  export-notes.txt       # Only when there are export warnings
```

Markdown includes a YAML header with available title, author, source and publication date, plus the export timestamp. The title, attribution and original link also appear in the document body. Standard relative links are intended for Obsidian, GitHub and VS Code.

## Build and check

Use Node.js 20.19 or later and npm. Dependencies are locked in `package-lock.json`.

```sh
npm ci
npm run check
```

`check` runs TypeScript checks, behavior tests and the build. Individual commands are `npm run typecheck`, `npm test` and `npm run build`.

Build outputs:

- `dist/chrome/`: unpacked Chrome extension.
- `dist/medium-downloader-chrome.zip`: extension distribution archive, containing `manifest.json` at its root.

After rebuilding an installed unpacked extension, click its **Reload** button on `chrome://extensions`. Generated files and personal article downloads are excluded from version control.

The local version was tested with three articles in the owner's signed-in Chrome session: eight legacy code blocks in the first, 16 code blocks plus 20 images in the second, and 10 code blocks plus 12 images in a third article opened through Medium's own navigation. All exported code blocks matched the rendered source text, and all image files and local references were checked. Detailed validation notes are kept locally in `analysis/validation.md`, excluded from version control. Direct rendering in Obsidian and GitHub is still pending.

## Permissions and privacy

Articles are processed locally. There are no accounts for this extension, analytics, backend services or remote conversion APIs.

| Permission | Purpose |
| --- | --- |
| `activeTab` | Inspect the explicitly selected HTTPS page for Medium signals, including custom publication domains, and read the story only after identification. |
| `scripting` | Extract the rendered article and selected article metadata. |
| `downloads` | Save the resulting ZIP through Chrome. |
| `storage` | Retain export progress for the current browser session. Article contents are not stored here. |
| `offscreen` | Fetch resources and assemble the ZIP without keeping the popup open. |
| `https://miro.medium.com/*` | Download Medium-hosted article images. |
| Optional HTTPS host access | Request only the additional origins discovered in the article's resources. |

Resource downloads use HTTPS only. HTTP resources keep their original URL and generate an export note. Resource requests omit credentials and referrers. The extension does not read or export your cookies or authentication tokens. Files that require a separate authenticated resource request may fail and keep their original link.

The extension checks the selected page for a story ID, visible article structure and Medium platform signals. Custom domains require Medium title/body markers plus matching app links or article state and platform metadata or the Medium client script. Medium metadata plus the client script also supports identification without Apollo or app links. These are compatibility signals, not proof of server authenticity. No additional permanent site access is requested.

The extractor reads only rendered article content and selected fields for that article from Medium's page state when available. Conflicting article-state entries are ignored. Canonical URLs must identify the same story; relative links always resolve against the page actually opened. It does not call internal GraphQL endpoints, unlock paid stories or publish downloaded content.

Read the [privacy policy](docs/privacy.html). Public support: [ciudadtecnologica@yahoo.com](mailto:ciudadtecnologica@yahoo.com). The bundled panel also links to privacy and contact.

## Prepare a store release

To generate just the extension ZIP for a store update, run these commands from the project directory:

```sh
npm ci
npm run check
```

After the checks and build succeed, upload `dist/medium-downloader-chrome.zip` to the existing store item. This workflow also updates `dist/chrome/` for local testing. It does not generate store graphics or publish anything. Before building, ensure the version in `package.json` is higher than the version already uploaded to the store; if you change it, also update `package-lock.json` with `npm install --package-lock-only`.

To also regenerate store graphics, source archives and the publication kit, install dependencies with `npm ci` and then run:

```sh
npm run release
```

This runs the checks, builds the extension, generates store graphics with an isolated headless Chrome profile, and packages the source and publication kit. It requires a local Chrome/Chromium executable (`google-chrome` by default; override `STORE_SCREENSHOT_BROWSER` if needed). It does not access an existing browser session or publish anything.

Upload only `dist/medium-downloader-chrome.zip` as the extension. The separate `dist/medium-downloader-publication-kit.zip` contains listing copy, permission disclosures, privacy/support pages and graphics. `dist/medium-downloader-source.zip` contains allowlisted project sources for the public repository. `dist/SHA256SUMS.txt` records package checksums. The public repository is [luisjavierjn/medium-downloader](https://github.com/luisjavierjn/medium-downloader), with `master` as its default branch. The [support site](https://luisjavierjn.github.io/medium-downloader/) and [public privacy policy](https://luisjavierjn.github.io/medium-downloader/privacy.html) were confirmed online during the initial submission. The latest local documentation still needs to be pushed to update that site. Follow the [publication checklist](store/release-checklist.md).

## Limits of this version

- Supports individual articles on `medium.com`, its subdomains and recognized Medium publications on custom HTTPS domains. Other websites, non-HTTPS pages and custom pages lacking sufficient Medium signals are rejected.
- Maximum 200 resources, 20 MiB per file, 128 MiB of downloaded resources per export, three concurrent resource requests and 20 seconds per request.
- Selects an available image variant up to 2400 pixels wide when present. PNG, JPEG, GIF, WebP and AVIF are accepted after checking file signatures; SVG and other formats are reported as unsupported.
- Ordinary links, including `.txt`, `.json`, `.csv`, source code, GitHub and Colab links, keep their names and original destinations. They are never downloaded or used to request host permissions. Links in captions, lists, quotes, tables and preview cards follow the same rule.
- GitHub Gist code rendered in an accessible same-origin Medium media iframe is preserved as fenced code, with indentation, blank lines, an inferred language when the displayed filename identifies it, and its original file link. Viewer line numbers and controls are excluded. Ordinary Gist links are never downloaded. An unavailable or cross-origin viewer remains linked with an export note; retry after loading the article if appropriate.
- A Jupyter notebook embedded as a GitHub Gist keeps its filename and original link in the Markdown. It is not downloaded and does not request resource-host permissions, even if the notebook viewer cannot load.
- A supported text/source file actually displayed in an iframe can be included as an attachment. It must be UTF-8 text; recognized extensions include `.txt`, `.csv`, `.json`, `.py`, `.java`, `.ts` and `.proto`. Hidden frames are excluded. Code already visible in the article is preserved directly in the Markdown.
- For a displayed file embed, GitHub file viewers and GitHub-backed Colab notebooks can be resolved to raw files on `raw.githubusercontent.com`. This does not apply to ordinary links. Downloaded notebooks are validated as notebook JSON; no code is executed. Failed downloads keep the original embed link and produce an export note.
- Resource redirects are rejected in this version. Permission denial, inaccessible hosts, unsupported formats and redirects produce partial exports.
- The extractor works from the rendered article even when Medium's structured state is missing or still belongs to a previous story. It adds a layout warning only if neither structured paragraphs nor recognizable body paragraphs are available. A visible paywall/preview signal also adds a note. Completeness cannot be guaranteed from missing access signals alone.
- Complex merged tables are flattened with a warning. Superscript becomes plain text. Some unsupported embeds may require the original article.
- Reader highlights, recommendations, avatars and interaction controls are excluded. A link preview that cannot be placed reliably may appear at the end with an export note.

## Architecture

| Directory | Responsibility |
| --- | --- |
| `src/core` | Browser-independent article model, Markdown serialization and ZIP creation. |
| `src/extractors` | Medium DOM extraction and optional structured-data enrichment. |
| `src/resources` | Resource discovery, validation, limits and downloads. |
| `src/browser` | Chrome adapter, job coordination, download lifecycle and offscreen worker. |
| `src/ui` | English popup with article information, export progress, privacy, contact and optional donations. |
| `tests` | Synthetic article fixtures and behavior tests. |

The extraction function is self-contained because Chrome serializes it into the article's page context. Browser APIs remain in the browser adapter.

## Support the project

The extension is free to use. If you find it useful, you can [support this project on Ko-fi](https://ko-fi.com/luisjavierjn). Donations are always optional.

The same support link is available discreetly in the extension panel. GitHub's Sponsor button can optionally use a `.github/FUNDING.yml` file containing `ko_fi: luisjavierjn`.

## License

MIT © 2026 luisjavierjn. See [LICENSE](LICENSE). Built distributions include the license notice for the bundled `fflate` dependency.

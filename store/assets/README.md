# Store graphics and example export

Generated with `npm run store:assets` after `npm run build`. Requires a local Chrome/Chromium executable (default: google-chrome; override STORE_SCREENSHOT_BROWSER).

The script creates disposable headless profiles in the OS temporary directory, blocks external host resolution and removes the profiles afterward. It never connects to an existing Chrome window or account.

- screenshot-01.png and screenshot-02.png: 1280 × 800, real packaged popup HTML/CSS/JavaScript with a mocked Chrome adapter and original synthetic article data. The example article, Markdown source and folder view outside the panel illustrate input/output; they are not extra extension screens. Both images are labelled demonstrations.
- icon-128.png: 128 × 128, project icon.
- promo-440x280.png: optional 440 × 280 promotional tile.
- demo-chart.png: original generated chart, used only in the sample.
- example-export.zip: output produced by the real core packager from synthetic article data; no requests to Medium. The article URL is illustrative and not a live story.

All graphics are code-generated. No private accounts, browser screenshots or third-party articles were used. Generated sample content and graphics are covered by the project's MIT license.

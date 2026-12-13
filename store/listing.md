# Chrome Web Store listing — English

Copy the field contents below into the developer dashboard. Draft for version 0.1.2, not yet submitted. Version 0.1.1 was submitted on December 10, 2026 and was pending review at the last confirmation. Repository, homepage and privacy pages have been confirmed public.

## Name (from manifest)

Medium Downloader

## Short description (from manifest)

Save a Medium article as a Markdown ZIP with images and displayed files. Keep ordinary links intact.

## Language and category

English. Category used for the initial submission: Productivity → Tools.

## Detailed description

Save the Medium article you are reading as a ZIP containing Markdown and local images, ready to keep in your notes and read offline.

Click the extension icon on a Medium article, then choose Download ZIP. Extract the ZIP and open article.md with its assets folder alongside it.

• Keeps headings, paragraphs, lists, quotes, code blocks, links and image captions.
• Includes accessible article images and supported text or source files actually displayed inside the article.
• Keeps ordinary links as named, clickable links without downloading their targets, including links to .txt, .json, GitHub and Colab.
• Preserves videos and interactive content as links with descriptions.
• Includes the original article link, available author and publication date, and an export timestamp.
• Uses standard Markdown and relative image paths for tools such as Obsidian, GitHub and VS Code.
• Reports export notes when resources cannot be saved.

Your article is converted locally on your device. There are no extension accounts, analytics or remote conversion servers. The extension requests article resources from their original hosts, and may ask you for access to an additional resource host. It does not send article text to the developer.

Supports articles on medium.com, its Medium subdomains and recognized Medium publications on custom HTTPS domains. Open the full article using your normal Medium access before exporting. This extension does not unlock paid articles or bypass access restrictions. Custom domains are recognized using visible Medium article structure and matching platform signals; unrelated pages or pages without sufficient signals are rejected. Some embeds, unsupported image formats and resources requiring separate authentication remain online links. Resource downloads use HTTPS only.

Free, open source and MIT licensed. Donations are optional and do not unlock features.

Independent project by luisjavierjn. Not affiliated with or endorsed by Medium or Google. Downloaded articles retain their original attribution; exporting does not grant redistribution rights.

Support: ciudadtecnologica@yahoo.com
Optional donations: https://ko-fi.com/luisjavierjn

## Public source repository

https://github.com/luisjavierjn/medium-downloader

Confirmed public on December 10, 2026. Default branch: master.

## Homepage and privacy URLs

- Homepage / support: https://luisjavierjn.github.io/medium-downloader/
- Privacy: https://luisjavierjn.github.io/medium-downloader/privacy.html

Both Pages URLs were confirmed online with HTTP 200 after the owner enabled Pages on master /docs. Local documentation changes must still be pushed to update the public site.

## Graphics

- `assets/icon-128.png`: store icon.
- `assets/screenshot-01.png`: local demonstration of the real panel with synthetic article data.
- `assets/screenshot-02.png`: local demonstration of the export outcome with synthetic article data.
- `assets/promo-440x280.png`: optional small promotional tile.

The screenshots are explicitly labelled demonstrations. They contain original sample content, no account information and no third-party articles. See `assets/README.md` for reproduction details.

# Reviewer instructions — English

Medium Downloader has one purpose: save the current, user-selected Medium article as a Markdown ZIP with its accessible images and supported displayed files. No extension account, payment or special test credentials are required.

1. Open a complete public article on https://medium.com/ (or a Medium article subdomain). Choose an article accessible to you without a paid account. Do not use a custom publication domain outside medium.com.
2. Click the Medium Downloader icon. The panel should show the article title and author when available.
3. Click Download ZIP. If the article contains images or supported visible file embeds on another host, Chrome may request that specific host permission. Approve it to include accessible resources, or decline to exercise a partial export.
4. After the ZIP is saved, extract it. Open article.md and keep assets/ beside it. Check the original source link, attribution, headings, code and local images. Ordinary links retain their text and URLs and do not trigger downloads of their targets.
5. Close the popup during an export, then reopen it to check progress. Export work belongs to the background/offscreen extension context.
6. Click Privacy in the panel to open the bundled policy. Contact opens the user's mail application; Support this project opens Ko-fi externally. Both are voluntary; no email account or donation is needed to export.

The extension only exports content already accessible in the user's normal browser session. It does not bypass paywalls. Authentication is not required for public articles; member-only stories need the user's own normal Medium access, and a visible preview can produce a partial export warning.

Images that cannot be fetched over HTTPS, unsupported formats, redirects or resources requiring separate authentication produce export notes and keep their original URL. Videos and interactive content remain links with descriptions. This is expected behavior, not a remote-code feature.

All executing code is packaged. The only required persistent host permission is the Medium image CDN; additional resource origins are optional and requested in the export action. There is no backend or analytics.

The public listing screenshots use explicitly labelled synthetic demonstration data to avoid exposing private accounts or republishing third-party articles. They show the packaged panel UI; they are not evidence of store approval.

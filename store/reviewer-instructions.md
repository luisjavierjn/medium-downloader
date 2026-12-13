# Reviewer instructions — English

Draft for version 0.1.2, not yet submitted.

Medium Downloader has one purpose: save the current, user-selected Medium article as a Markdown ZIP with its accessible images and supported displayed files. No extension account, payment or special test credentials are required.

1. Open a complete public Medium article, either on medium.com, a Medium subdomain or a Medium publication using a custom HTTPS domain. Public example supplied by the author: https://luisjavierjn.medium.com/the-optimal-stop-loss-formula-3746b66d801d. No paid account is required for public articles.
2. Click the Medium Downloader icon. The selected HTTPS page is checked for an individual story ID, visible Medium structure and platform signals. Unsupported pages are rejected. The panel should show the article title and author when available.
3. Click Download ZIP. If the article contains images or supported visible file embeds on another host, Chrome may request that specific host permission. Approve it to include accessible resources, or decline to exercise a partial export.
4. After the ZIP is saved, extract it. Open article.md and keep assets/ beside it. Check the original source link, attribution, headings, code and local images. Ordinary links retain their text and URLs and do not trigger downloads of their targets.
5. Close the popup during an export, then reopen it to check progress. Export work belongs to the background/offscreen extension context.
6. Click Privacy in the panel to open the bundled policy. Contact opens the user's mail application; Support this project opens Ko-fi externally. Both are voluntary; no email account or donation is needed to export.

The extension only exports content already accessible in the user's normal browser session. It does not bypass paywalls. Authentication is not required for public articles; member-only stories need the user's own normal Medium access, and a visible preview can produce a partial export warning.

Images that cannot be fetched over HTTPS, unsupported formats, redirects or resources requiring separate authentication produce export notes and keep their original URL. Videos and interactive content remain links with descriptions. This is expected behavior, not a remote-code feature.

All executing code is packaged. The only required persistent host permission is the Medium image CDN; additional resource origins are optional and requested in the export action. There is no backend or analytics.

A custom-domain regression example is https://python.plainenglish.io/how-to-write-a-book-in-markdown-a-complete-guide-for-everyone-be02c6fa90e7. Availability depends on normal access to that article. Custom-domain recognition uses visible Medium title/body markers plus matching platform evidence; Apollo is optional. No permanent permission to read all sites is required.

The public listing screenshots use explicitly labelled synthetic demonstration data to avoid exposing private accounts or republishing third-party articles. They show the packaged panel UI; they are not evidence of store approval.

# Privacy practices — copy for the developer dashboard

Draft for version 0.1.2; no additional permissions were added for custom publication domains. The public policy must match this version before submission. The packaged policy is `privacy.html`; the source is `docs/privacy.html`. Public support contact: ciudadtecnologica@yahoo.com.

## Single purpose

Convert the Medium article explicitly selected by the user into a local ZIP containing Markdown, article images and supported text or source files actually displayed inside the article, preserving ordinary hyperlinks as links.

## Permission justifications

| Permission | English text to paste |
| --- | --- |
| activeTab | Grants temporary access to the HTTPS tab explicitly selected by the user. Checks article structure and Medium platform signals, including on custom publication domains, and extracts article content only after identification. No background monitoring of tabs or browsing history. |
| scripting | Runs the packaged detector and extractor on the selected tab. Confirms Medium using the page URL, visible article structure, metadata, app links and/or matching article state, then reads the rendered article. It does not execute downloaded scripts. |
| downloads | Saves the generated ZIP locally and checks completion of this extension's own download identifiers. It does not enumerate unrelated downloads. |
| storage | Stores the latest export title, progress, timestamps, outcome and warning messages in chrome.storage.session so the panel can recover progress after closing. Article bodies are held in memory, not persisted in extension storage. |
| offscreen | Creates an extension offscreen document to download article resources, generate the ZIP and manage its temporary Blob URL while the popup is closed. |
| https://miro.medium.com/* | Downloads article images from Medium's image CDN, using credential-free HTTPS requests. |
| Optional https://*/* | Article images and supported files actually displayed in visible embeds may be hosted on varying external HTTPS domains. The extension requests permission only for the specific origins discovered in those resources when the user clicks Download ZIP. Ordinary links do not trigger requests or downloads. Local/private addresses are rejected. No automatic broad wildcard permission request is made. |

## Remote code

Select **No, I am not using remote code**.

All executing JavaScript and libraries are bundled in the uploaded ZIP. Fetched images and displayed text/source files are data used in the export and are never executed. No remote scripts, eval, analytics or conversion API.

## Data usage

Disclose **Website content** and **Web history** (the latter covers the URL of the selected Medium page and resource URLs; there is no history database or background monitoring). They are handled solely to perform the user-requested export, on the device. Article content can contain author attribution and other information already on the page; the extension does not separately collect user identity, credentials, personal communications or payment information.

The extension does handle website data locally. Do not select a blanket “does not collect or use any user data” assertion if it would exclude this processing. Google explicitly requires disclosure even for local-only processing. If the dashboard labels change, preserve this accurate distinction: selected website content and URLs are processed locally; no developer collection or transmission of article text.

Certifications supported by this implementation:

- No sale or transfer of user data for purposes unrelated to the extension's single purpose.
- No use or transfer of data for unrelated purposes.
- No use or transfer of data to determine creditworthiness or for lending purposes.

Resource providers necessarily receive the requested resource URL and normal network metadata to serve images/files. Requests omit cookies and referrers. Ko-fi opens only after clicking its external link; donations are handled outside the extension. Support emails are voluntary and external to the extension.

The account owner must review and certify the form's actual wording before submission.

## Official sources checked December 10, 2026

- https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- https://developer.chrome.com/docs/webstore/program-policies/user-data-faq
- https://developer.chrome.com/docs/webstore/program-policies/policies/

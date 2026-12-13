# Source adapters

Tools MI indexes public sources through adapters rather than hardcoding a single platform.

Supported adapters:
- GitHub public repository search and file history.
- RSS 2.0 / Atom feeds.
- Public HTML pages with machine-readable publication or modification dates.
- Public Telegram channel preview pages, extracting links from individual dated posts.
- Public file-host links discovered from those pages (Google Drive, MediaFire, Mega, and Alight links).

A source can be added to data/sources.json:
- feeds: { "name", "url", "category" }
- pages: { "name", "url", "category" }

A page/feed must expose a reliable date and a working public link. Entries with missing dates, dates older than six calendar months, or unavailable links are not published in the catalog. This prevents the indexer from guessing freshness.

The adapter model is extensible: add another platform parser when its public page format is known. "Any source" means any public source that can be accessed and parsed reliably; private groups, login-gated pages, inaccessible links, and platforms without accessible metadata cannot be indexed automatically.

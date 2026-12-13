# Tools MI API

Standalone API for the Tools MI script directory. The Vercel project should use this folder as its Root Directory.

## Endpoints

- GET /api/health
- GET /api/scripts?search=replace&category=Argus&sort=latest&limit=30&offset=0
- GET /api/categories

The API only displays entries with a verifiable publication or update timestamp within the last six calendar months. Missing dates are excluded. The browser receives original source and download URLs; this service does not re-host script files.

## Data sync

The daily GitHub Actions workflow builds data/scripts.json from:
1. Public GitHub repositories discovered by search queries.
2. Public RSS/Atom feeds and public HTML source pages configured in data/sources.json.

Add more source adapters without changing the API response contract. Sources must be public, accessible, have verifiable dates, and expose a real downloadable file link. The indexer does not mirror or redistribute files.

Run locally:
- npm test
- GITHUB_TOKEN=<token> npm run sync

The GitHub token is supplied automatically by GitHub Actions; no user-entered API key is required.

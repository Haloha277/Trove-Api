# Trove KOMIKU API

Backend API untuk modul KOMIKU di dalam Trove. Bukan frontend atau aplikasi terpisah. Frontend akan dibuat/diintegrasikan kemudian melalui prompt Google AI Studio setelah backend selesai dan disetujui.

## Fitur
- Search, trending, detail, latest chapter, chapter feed.
- Reader manifest dan image proxy MangaDex@Home.
- HMAC image token stateless berumur 5 menit agar reader berjalan di serverless multi-instance.
- Filter teen-safe ketat: hanya rating manga `safe`; chapter mewarisi rating manga induknya. Rating tidak diketahui ditolak.
- Atribusi MangaDex dan grup scanlation pada data chapter.
- Cache metadata sementara, antrean request upstream, timeout, CORS configurable, rate limit dasar.
- Unit tests dan GitHub Actions CI.

## Provider dan ketentuan
MVP hanya memakai MangaDex API. Kebijakan resmi mewajibkan kredit MangaDex, kredit grup scanlation saat chapter dibaca, menghormati permintaan penghapusan dari grup yang memenuhi syarat, dan melarang iklan/layanan berbayar pada aplikasi yang memakai API mereka.
- API docs: https://api.mangadex.org/docs/
- Acceptable use: https://api.mangadex.org/docs/redoc.html#section/Acceptable-use-policy
- Limitations: https://api.mangadex.org/docs/2-limitations/

KOMIKU tetap tanpa iklan, subscription, paywall, atau monetisasi akses konten MangaDex. Tidak ada scraping agregator, bypass DRM/paywall/geo restriction, atau penyimpanan permanen halaman komik. Cakupan manga/manhwa/manhua bergantung katalog dan bahasa MangaDex. Webtoon original tidak diklaim tersedia; konten yang tidak mengizinkan integrasi hanya ditautkan ke provider resmi.

## Local
Node.js 20+: `cd komiku-api && cp .env.example .env && npm install && npm run check && npm test && npm start`.
Set APP_USER_AGENT ke identitas aplikasi yang dapat dihubungi. Set IMAGE_PROXY_SECRET ke random secret panjang dan simpan hanya di environment hosting. Production CORS_ORIGINS harus dibatasi ke origin Trove.

## Endpoints
| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health` | Healthcheck |
| GET | `/api/komiku/providers` | Provider capabilities |
| GET | `/api/komiku/search?q=naruto&limit=20&offset=0` | Search |
| GET | `/api/komiku/trending?limit=20` | Trending |
| GET | `/api/komiku/latest?language=en&limit=20` | Latest chapter |
| GET | `/api/komiku/manga/:id` | Detail |
| GET | `/api/komiku/manga/:id/chapters?language=en&limit=100&offset=0` | Chapter list |
| GET | `/api/komiku/chapter/:id/pages` | Page manifest + attribution |
| GET | `/api/komiku/images/:chapterId/:file?token=...` | Signed image proxy |

## Attribution required in UI
Tampilkan Source: MangaDex dengan link, nama/link grup scanlation dari `scanlationGroups`, dan kanal kontak Trove untuk permintaan takedown. Jangan menghapus atribusi walau metadata di-cache.

## Vercel
Framework Express, root directory `komiku-api`, Node 20.x, install `npm install`, build command kosong. Required env: `APP_USER_AGENT`, `IMAGE_PROXY_SECRET`, `CORS_ORIGINS`. Jangan aktifkan billing berbayar; gunakan kuota Hobby dan hentikan bila kuota gratis tidak mencukupi.

## Limitasi MVP
Metadata cache dan rate limiter masih in-memory (bukan distributed). Bookmark/history/progress belum disediakan karena autentikasi Trove belum ditentukan. Provider kedua belum ditambahkan karena izin chapter reader belum diverifikasi. Belum ada klaim deployment/live availability sebelum endpoint diuji.

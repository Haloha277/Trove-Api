# Trove KOMIKU API

Backend API untuk modul **KOMIKU** di dalam Trove. Ini bukan frontend dan bukan aplikasi terpisah. Frontend akan dibuat/diintegrasikan kemudian melalui prompt Google AI Studio setelah backend selesai dan disetujui.

## Status implementasi

- [x] MangaDex metadata search, trending, detail, chapter feed
- [x] Reader manifest dan server-side image proxy (tidak mengandalkan hotlink browser)
- [x] Strict teen-safe gate: hanya rating `safe`; rating tidak dikenal, `suggestive`, `erotica`, dan `pornographic` ditolak
- [x] Scanlation-group attribution dikirim bersama data chapter
- [x] Cache metadata di memori, antrean request upstream, timeout, rate limit API
- [x] CORS configurable, health endpoint, tests
- [ ] Provider kedua yang secara eksplisit mengizinkan in-app chapter display
- [ ] Deploy dan live endpoint verification
- [ ] Frontend Trove integration (tahap terpisah)

## Provider dan batas hak penggunaan

MVP ini hanya memakai **MangaDex API**. API MangaDex mewajibkan:
1. Kredit MangaDex.
2. Kredit grup scanlation/penerjemah jika chapter dapat dibaca.
3. Tidak memasang iklan atau menjual akses/fitur yang disediakan oleh API MangaDex.
4. Menghormati permintaan penghapusan konten dari grup scanlation yang memenuhi ketentuan MangaDex.

Referensi resmi:
- API docs: https://api.mangadex.org/docs/
- Acceptable use policy: https://api.mangadex.org/docs/redoc.html#section/Acceptable-use-policy
- Limitations/rate limits: https://api.mangadex.org/docs/2-limitations/

KOMIKU harus tetap tanpa iklan, tanpa langganan, tanpa paywall, dan tanpa monetisasi akses konten MangaDex. Jika syarat provider berubah, hentikan akses provider sampai integrasi ditinjau ulang.

**Cakupan konten:** MangaDex dapat memiliki judul manga, manhwa, dan manhua, tetapi ketersediaan bergantung pada katalog dan bahasa terjemahan yang tersedia. API ini tidak mengklaim memiliki seluruh judul/episode Webtoon original. Webtoon yang tidak menyediakan izin integrasi hanya boleh ditautkan ke halaman resmi, bukan disalin atau di-proxy.

Tidak ada scraping situs agregator, bypass DRM/paywall/geo-block, pengunduhan massal, atau penyimpanan permanen halaman komik. Image proxy hanya meneruskan permintaan halaman yang diminta pembaca dan memakai manifest sementara dari endpoint resmi MangaDex@Home.

## Menjalankan lokal

Node.js 20+ diperlukan.

```bash
cd komiku-api
cp .env.example .env
npm install
npm test
npm run check
npm start
```

Atur `APP_USER_AGENT` ke identitas aplikasi yang nyata dan dapat dihubungi. Untuk production, atur `CORS_ORIGINS` ke origin Trove yang sebenarnya, bukan `*`.

## Endpoint

Base path: `/api/komiku`

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health` | Status layanan (di luar base path) |
| GET | `/providers` | Provider dan kapabilitas |
| GET | `/search?q=naruto&limit=20&offset=0` | Cari judul |
| GET | `/trending?limit=20` | Judul populer berdasarkan follows |
| GET | `/latest?language=en&limit=20` | Chapter terbaru |
| GET | `/manga/:id` | Detail manga |
| GET | `/manga/:id/chapters?language=en&limit=100&offset=0` | Daftar chapter |
| GET | `/chapter/:id/pages` | Manifest halaman + kredit |
| GET | `/images/:chapterId/:file?quality=data` | Proxy halaman dari MangaDex@Home |

Semua respons API berbentuk JSON kecuali endpoint image. Batas limit pencarian 100 dan feed chapter 500. Offset dibatasi hingga 10.000 sesuai batas provider.

## Atribusi wajib di UI

Setiap layar detail/reader yang memakai sumber ini wajib menampilkan:
- "Source: MangaDex" dengan tautan ke halaman sumber.
- Nama grup scanlation/penerjemah beserta tautan grup yang dikembalikan di `scanlationGroups`.
- Cara menghubungi pengelola Trove untuk permintaan penghapusan/takedown, dan proses internal untuk segera menonaktifkan judul/chapter yang diminta.

Jangan menghilangkan kredit walaupun data di-cache. Frontend wajib merender metadata atribusi dari respons API.

## Deployment

Folder ini adalah root project untuk deployment terpisah dari root repo `Trove-Api`. Set root directory hosting ke `komiku-api`, build command kosong, install command `npm install`, start command `npm start`. Environment variables minimum: `APP_USER_AGENT`, `CORS_ORIGINS`. Jangan aktifkan billing berbayar; hentikan deployment jika kuota gratis tidak mencukupi.

## Catatan teknis / batasan

- Cache saat ini in-memory: akan kosong saat instance restart dan tidak berbagi antar-instance.
- Rate limiter in-memory: cukup sebagai guard dasar satu instance, bukan proteksi terdistribusi.
- Endpoint gambar memerlukan pemanggilan `/chapter/:id/pages` lebih dulu agar manifest sementara tersedia.
- CORS wildcard hanya untuk pengembangan; batasi origin pada deployment.
- Tidak ada akun pengguna, bookmark, atau sinkronisasi progress di backend tahap ini. Itu dapat ditambahkan setelah arsitektur autentikasi Trove ditentukan.
- Belum ada klaim deployment/live availability. Uji endpoint provider dan hosting sebelum menyatakan siap produksi.

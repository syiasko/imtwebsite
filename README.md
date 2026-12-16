# IMT Karoseri - Website Showcase

Single-page React app untuk showcase **PT. INDRAPRASTA MULIA TEKNIK** (IMT Karoseri) — produsen kendaraan khusus: mobil pemadam, ambulance, golf car, mobil rantis, food truck, dan mobil satelit.

## Fitur

### Public
- Hero section + section YouTube embed di bawah hero
- Showcase kendaraan per kategori dengan filter & search
- Detail spesifikasi kendaraan + slideshow auto-play
- Katalog produk (`/katalog`): dibuat otomatis dari daftar kategori dan unit
  dalam format A4 landscape (mengikuti IMT Catalogue 2023), dalam bahasa yang
  dipilih pengunjung (ID/EN). Halaman itu pratinjaunya; tombol Download PDF
  membuat file PDF langsung di browser (`src/catalog/`, react-pdf) tanpa
  dialog print. Tidak ada file PDF yang perlu diupload
- Halaman kontak dengan Google Maps embed + WhatsApp CTA

### Admin Panel (`/dapurnyaimt`)
- Login username + password lewat Firebase Auth; Supabase menerima token
  Firebase (Third-Party Auth). Role **admin** dan **editor** disimpan di tabel
  `profiles` dan diperiksa oleh row level security (RLS)
- **Kategori** — CRUD kategori kendaraan
- **Kendaraan** — CRUD unit dengan upload foto (ke R2), spec key/value, fitur unggulan
- **Company Setting** — identitas perusahaan, kontak, YouTube, Google Maps
- **Greeting** — teks sambutan TV signage
- **Pengguna** (admin) — tambah user, ubah nama/role, atur ulang password, hapus
- **Akses AI** — token untuk AI agent (lihat di bawah)
- **Ganti password** — setiap user mengganti password-nya sendiri

### Kelola lewat AI agent (MCP)
Fitur panel admin juga tersedia sebagai tools MCP, supaya admin bisa mengubah
konten lewat chat di Claude Code, Codex, atau agent lain. Tab **Akses AI** di
panel membuat token untuk endpoint `/api/mcp` dan menampilkan sesi agent yang
aktif. Token bertindak sebagai akun pembuatnya, dengan role-nya. Lihat
[`mcp/README.md`](mcp/README.md).

## Stack

- React 18 + Vite 5 + React Router 6, Tailwind CSS 3
  (palette `primary #00428f` / `secondary #feae00`)
- **Supabase** (Postgres + Auth): katalog, pengaturan, pesan kontak, akun, token AI.
  Skema dan RLS di `supabase/migrations/`
- **Cloudflare R2**: foto unit (ukuran penuh 1600 px dan kecil 640 px),
  dilayani lewat CDN di `https://artu.imtindonesia.com`
- **Firebase**: bagian realtime saja: greeting signage (`settings/greeting`)
  dan versi katalog (`signals/catalog`) di Firestore, plus Analytics. Katalog
  sendiri tidak di Firestore (lihat [Sinkron katalog](#sinkron-katalog))
- **Vercel**: hosting + fungsi `api/` (upload media, akun, greeting, MCP)

## Arsitektur data

- Halaman publik membaca `categories`, `vehicles`, `settings` dari Supabase
  sekali saat dibuka (sekitar 70 KB), lalu foto dimuat dari CDN sesuai
  kebutuhan (thumbnail di kartu, ukuran penuh di halaman detail).
- `vehicles.images` menyimpan key R2 (`vehicles/<id>/<uuid>.jpg`; versi kecil
  `...-sm.jpg`) atau URL https untuk gambar eksternal. `src/lib/media.js`
  mengubah key jadi URL.
- Upload dari panel: browser mengompres foto, minta presigned URL ke
  `api/media.js`, lalu mengunggah langsung ke R2.
- Panel memakai Supabase Realtime, jadi perubahan dari admin lain atau AI
  agent langsung terlihat.

## Setup (sekali)

1. **Supabase**: terapkan skema dengan
   `npx supabase db push --db-url "$SUPABASE_DB_URL"`. Di dashboard
   Authentication, Sign In / Providers, Third-Party Auth: tambahkan
   **Firebase** dengan project ID `imtwebsite-ddf59`. Matikan juga **Allow new
   users to sign up** (Supabase Auth tidak dipakai lagi).
2. **Firebase**: Authentication, Sign-in method: aktifkan **Email/Password**
   (biarkan **Anonymous** aktif, aplikasi kiosk memakainya). Akun dibuat dari
   panel (Pengguna) lewat `api/admin-users.js`, yang juga memasang claim
   `role: authenticated` yang diwajibkan Supabase.
3. **R2**: bucket `imt-website-media`; hubungkan custom domain
   `artu.imtindonesia.com` (R2, bucket, Settings, Custom Domains). Jangan
   pakai URL `r2.dev`: sebagian ISP di Indonesia memblokirnya.
4. **Vercel env**: isi semua variabel server di `.env.example`
   (`SUPABASE_SECRET_KEY`, `R2_*`, `MEDIA_BASE_URL`, `FIREBASE_SERVICE_ACCOUNT`,
   `CATALOG_WEBHOOK_SECRET`).
   `FIREBASE_SERVICE_ACCOUNT` wajib: server memakainya untuk memeriksa login.
   Variabel `VITE_*` publik sudah ada di `.env.production`.
5. **Firestore rules**: `firebase deploy --only firestore:rules` (yang bisa
   dibaca hanya `settings/greeting`, `signals/catalog`, dan sementara salinan
   katalog lama untuk build TV sekarang; semua tulis lewat server).
6. **Sinyal katalog**: buat secret acak (`openssl rand -hex 32`), isi sebagai
   `CATALOG_WEBHOOK_SECRET` di Vercel, lalu simpan di Vault Supabase (SQL
   Editor) setelah migrasi `20261217000000_catalog_changed_webhook.sql`:
   ```sql
   select vault.create_secret('https://www.imtindonesia.com/api/catalog-changed', 'catalog_webhook_url');
   select vault.create_secret('<secret yang sama>', 'catalog_webhook_secret');
   ```
   Sebelum dua secret itu ada, trigger tidak melakukan apa-apa dan pengunjung
   tetap dapat katalog (tanpa pembaruan otomatis).
7. **Heartbeat Supabase**: `api/heartbeat.js` menjalankan satu query kecil
   setiap 5 hari (jadwal `supabase-heartbeat` di `vercel.json`, jam 03.00 WIB)
   supaya project free plan tidak di-pause. Hanya aktif di Production; riwayat
   dan tombol **Run Schedule** ada di dashboard Vercel, menu Schedules.
8. **Lindungi kuota free plan dari lonjakan bot** (sekali, di dashboard):
   - Vercel, Firewall: aktifkan **Bot Protection** dan **AI Bots** (managed
     rules), lalu buat rate limit untuk path `/api/` per IP.
   - Cloudflare, zona `imtindonesia.com`: aktifkan **Bot Fight Mode**; buat
     rate limiting rule untuk host `artu.imtindonesia.com`; di Billing,
     Notifications, pasang alert pemakaian R2. R2 satu-satunya layanan di sini
     yang bisa menagih biaya kalau melewati kuota gratis.

## Sinkron katalog

Katalog hanya diminta ulang kalau datanya berubah. Selama tidak ada
perubahan, website dan signage memakai salinan di perangkat, tanpa request ke
CDN atau database.

1. Panel, AI agent, atau skrip mengubah `categories`, `vehicles`, atau
   `settings` di Supabase.
2. Trigger database (pg_net) memanggil `api/catalog-changed.js`, yang
   menulis `signals/catalog { version }` di Firestore. Versinya timestamp.
3. Website dan TV mendengarkan dokumen itu (`onSnapshot`, satu read per
   kunjungan plus satu per perubahan). Kalau versinya lebih baru dari
   salinan di `localStorage`, mereka mengambil `/api/catalog?v=<versi>`
   (TV: `/api/signage?v=<versi>`) sekali.
4. URL berversi di-cache permanen di CDN dan browser, jadi Supabase di-query
   sekali per perubahan. Versi yang tidak dikenal di-redirect ke versi
   sekarang tanpa query, jadi tidak bisa dipakai menembus cache.

Kunjungan pertama (belum ada salinan) langsung mengambil `/api/catalog`
tanpa versi (cache CDN 5 menit, salinan terakhir tetap disajikan sampai 7 hari
kalau Supabase mati). Staf di panel membaca Supabase langsung lewat Supabase
Realtime. Kode klien: `src/lib/catalogSync.js`.

## Signage TV

Database signage dipisah per jenis data:

| Data | Sumber | Cara baca di TV |
| --- | --- | --- |
| Greeting (teks sambutan, nama tamu) | Firestore `settings/greeting` | `onSnapshot`, realtime |
| Kategori, unit, foto, data perusahaan | Supabase (sama dengan website) | `GET /api/signage?v=<versi>` saat `signals/catalog` berubah |

`/api/signage` mengembalikan `{ categories, vehicles, company, version }`
dengan bentuk yang sama seperti dokumen Firestore lama (`categoryId`,
`youtubeUrl`, `images` berupa URL penuh, plus `thumbs` versi kecil), jadi
aplikasi TV cukup mengganti pembacaan koleksi Firestore dengan satu fetch.
CORS terbuka. Greeting dan perubahan unit tampil di TV dalam hitungan detik,
tanpa polling.

Contoh di aplikasi TV (web):

```js
import { doc, getFirestore, onSnapshot } from "firebase/firestore";

// Greeting: realtime dari Firestore
onSnapshot(doc(getFirestore(app), "settings", "greeting"), (s) => showGreeting(s.data()));

// Produk: dari salinan lokal; fetch hanya saat versi katalog berubah
const saved = JSON.parse(localStorage.getItem("imt.signage") || "null");
if (saved) showProducts(saved);
onSnapshot(doc(getFirestore(app), "signals", "catalog"), async (s) => {
  const version = s.data()?.version;
  if (!version || version <= (saved?.version || 0)) return;
  const res = await fetch(`https://www.imtindonesia.com/api/signage?v=${version}`);
  if (!res.ok) return; // gagal: tetap tampilkan data terakhir
  const data = await res.json();
  localStorage.setItem("imt.signage", JSON.stringify(data));
  showProducts(data);
});
```

Urutan pindah:
1. Deploy website ini (endpoint `/api/signage` aktif).
2. Ubah aplikasi TV seperti contoh di atas, lalu pasang di TV.
3. Hapus blok TEMPORARY di `firestore.rules`, lalu
   `firebase deploy --only firestore:rules`.
4. Hapus salinan katalog lama di Firestore:
   `node --env-file=.env.local scripts/cleanup-firestore-legacy.mjs --catalog`
   (dry run), lalu ulangi dengan `--apply`.

### Pencegahan lonjakan traffic di kode

- Pengunjung memakai salinan katalog di `localStorage` dan hanya mengambil
  `api/catalog.js` saat versinya berubah (lihat [Sinkron katalog](#sinkron-katalog)).
  Supabase di-query sekali per perubahan, bukan per kunjungan.
- Form kontak lewat `api/contact.js` dengan BotID. Browser tidak bisa insert
  langsung ke `contact_messages` (migrasi `20261208000000_contact_via_api.sql`).
- Pengunjung hanya membaca satu dokumen Firestore (`signals/catalog`): satu
  read per kunjungan plus satu per perubahan katalog. SDK Firestore dimuat
  setelah halaman tampil.
- Foto di R2 punya `Cache-Control: immutable` 1 tahun, jadi disajikan
  dari cache Cloudflare tanpa membaca R2 lagi.

Username login dipetakan ke email `<username>@imtwebsite-ddf59.firebaseapp.com`
di Firebase Auth. Tidak ada email yang dikirim ke alamat itu.

Pindah login dari Supabase Auth ke Firebase Auth (sekali, setelah migrasi
`20261208000100_firebase_auth.sql`):
`node --env-file=.env.local scripts/move-staff-to-firebase-auth.mjs --apply`.
Password user tetap sama (hash bcrypt diimpor ke Firebase).

Migrasi dari Firestore (sudah dijalankan sekali, aman diulang):
`node --env-file=.env.local scripts/migrate-firestore-to-supabase.mjs`
(opsinya dijelaskan di komentar awal file).

## Cara menjalankan

```bash
npm install
npm run dev      # localhost:5173
npm run build    # produksi ke folder dist/
npm run preview  # preview hasil build
```

## Struktur

```
api/                 fungsi Vercel: catalog.js, signage.js, catalog-changed.js, media.js,
                     admin-users.js, greeting.js, mcp.js
server/              helper server: Supabase service client, R2, greeting, akun
mcp/tools.mjs        tools MCP (dipakai api/mcp.js)
scripts/             migrasi Firestore -> Supabase + R2
supabase/migrations/ skema + RLS
src/
  lib/               supabase.js (client), api.js (akses data), catalogSync.js
                     (cache katalog + sinyal versi), media.js, staff.js,
                     firebaseAuth.js (login, dimuat hanya di panel)
  firebase/config.js Analytics; greeting (Firestore) dimuat di panel
  context/           AuthContext (Firebase Auth), DataContext (data + aksi)
  pages/             halaman publik + admin/ (panel)
```

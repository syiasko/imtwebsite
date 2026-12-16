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
- **Firebase**: hanya greeting signage (`settings/greeting` di Firestore,
  realtime ke TV) dan Analytics. Produk di signage tidak dari Firestore lagi
  (lihat [Signage TV](#signage-tv))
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
   (`SUPABASE_SECRET_KEY`, `R2_*`, `MEDIA_BASE_URL`, `FIREBASE_SERVICE_ACCOUNT`).
   `FIREBASE_SERVICE_ACCOUNT` wajib: server memakainya untuk memeriksa login.
   Variabel `VITE_*` publik sudah ada di `.env.production`.
5. **Firestore rules**: `firebase deploy --only firestore:rules` (hanya
   `settings/greeting` yang bisa dibaca; semua tulis lewat server). Deploy
   setelah aplikasi TV membaca produk dari `/api/signage`, karena build TV lama
   masih membaca `categories` / `vehicles` di Firestore.
6. **Heartbeat Supabase**: `api/heartbeat.js` menjalankan satu query kecil
   setiap 5 hari (jadwal `supabase-heartbeat` di `vercel.json`, jam 03.00 WIB)
   supaya project free plan tidak di-pause. Hanya aktif di Production; riwayat
   dan tombol **Run Schedule** ada di dashboard Vercel, menu Schedules.
7. **Lindungi kuota free plan dari lonjakan bot** (sekali, di dashboard):
   - Vercel, Firewall: aktifkan **Bot Protection** dan **AI Bots** (managed
     rules), lalu buat rate limit untuk path `/api/` per IP.
   - Cloudflare, zona `imtindonesia.com`: aktifkan **Bot Fight Mode**; buat
     rate limiting rule untuk host `artu.imtindonesia.com`; di Billing,
     Notifications, pasang alert pemakaian R2. R2 satu-satunya layanan di sini
     yang bisa menagih biaya kalau melewati kuota gratis.

## Signage TV

Database signage dipisah per jenis data:

| Data | Sumber | Cara baca di TV |
| --- | --- | --- |
| Greeting (teks sambutan, nama tamu) | Firestore `settings/greeting` | `onSnapshot`, realtime |
| Kategori, unit, foto, data perusahaan | Supabase (sama dengan website) | `GET /api/signage` |

`/api/signage` mengembalikan `{ categories, vehicles, company, updatedAt }`
dengan bentuk yang sama seperti dokumen Firestore lama (`categoryId`,
`youtubeUrl`, `images` berupa URL penuh, plus `thumbs` versi kecil), jadi
aplikasi TV cukup mengganti pembacaan koleksi Firestore dengan satu fetch.
Respons di-cache CDN 60 detik dan CORS terbuka; TV cukup polling tiap
1-5 menit. Perubahan unit dari panel tampil di TV paling lambat sekitar
1 menit, greeting langsung.

Contoh di aplikasi TV (web):

```js
import { doc, getFirestore, onSnapshot } from "firebase/firestore";

// Greeting: realtime dari Firestore
onSnapshot(doc(getFirestore(app), "settings", "greeting"), (s) => showGreeting(s.data()));

// Produk: dari Supabase lewat website
const loadProducts = async () => {
  const res = await fetch("https://www.imtindonesia.com/api/signage");
  if (res.ok) showProducts(await res.json()); // gagal: tetap tampilkan data terakhir
};
loadProducts();
setInterval(loadProducts, 2 * 60 * 1000);
```

Urutan pindah:
1. Deploy website ini (endpoint `/api/signage` aktif).
2. Ubah aplikasi TV seperti contoh di atas, lalu pasang di TV.
3. `firebase deploy --only firestore:rules`
4. Hapus salinan katalog lama di Firestore:
   `node --env-file=.env.local scripts/cleanup-firestore-legacy.mjs --catalog`
   (dry run), lalu ulangi dengan `--apply`.

### Pencegahan lonjakan traffic di kode

- Pengunjung memuat katalog dari `api/catalog.js` yang di-cache CDN Vercel
  5 menit, bukan query Supabase per kunjungan. Kalau Supabase mati, salinan
  terakhir tetap disajikan sampai 7 hari. Perubahan dari panel terlihat
  pengunjung paling lambat 5 menit; staf membaca Supabase langsung.
- Form kontak lewat `api/contact.js` dengan BotID. Browser tidak bisa insert
  langsung ke `contact_messages` (migrasi `20261208000000_contact_via_api.sql`).
- Firestore (greeting) dan SDK-nya hanya dimuat di panel admin, jadi
  pengunjung tidak memakai kuota Firestore.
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
api/                 fungsi Vercel: catalog.js, signage.js, media.js, admin-users.js,
                     greeting.js, mcp.js
server/              helper server: Supabase service client, R2, greeting, akun
mcp/tools.mjs        tools MCP (dipakai api/mcp.js)
scripts/             migrasi Firestore -> Supabase + R2
supabase/migrations/ skema + RLS
src/
  lib/               supabase.js (client), api.js (akses data), media.js, staff.js,
                     firebaseAuth.js (login, dimuat hanya di panel)
  firebase/config.js Analytics; greeting (Firestore) dimuat di panel
  context/           AuthContext (Firebase Auth), DataContext (data + aksi)
  pages/             halaman publik + admin/ (panel)
```

import { useEffect, useId, useState } from "react";
import { useData } from "../../context/DataContext";
import { AccessDenied, useIsAdmin } from "../Admin";
import {
  DEFAULT_MAPS_PLACE_QUERY,
  buildMapsEmbedUrl,
} from "../../data/initialData";

export default function AdminSettings() {
  const isAdmin = useIsAdmin();
  if (!isAdmin) {
    return (
      <AccessDenied>
        Hanya pengguna dengan role <strong>Admin</strong> yang dapat mengubah
        Company Setting (identitas, kontak, YouTube, Maps). Hubungi administrator untuk perubahan.
      </AccessDenied>
    );
  }
  return <AdminSettingsInner />;
}

function AdminSettingsInner() {
  const { company, updateCompany } = useData();
  const [draft, setDraft] = useState(company);
  const [savingMsg, setSavingMsg] = useState("");
  const [savingErr, setSavingErr] = useState("");
  const addressId = useId();
  const embedId = useId();

  useEffect(() => {
    setDraft(company);
  }, [company]);

  const update = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const onSave = async (e) => {
    e.preventDefault();
    setSavingMsg("");
    setSavingErr("");
    try {
      // Auto-derive Maps embed URL when admin clears the field. Prefer the
      // recognised Place query (drops a properly labelled pin), fall back
      // to address only when no place query is set.
      const next = { ...draft };
      if (!next.mapsEmbedUrl) {
        const fallbackQuery =
          next.mapsPlaceQuery?.trim() ||
          DEFAULT_MAPS_PLACE_QUERY ||
          next.address;
        if (fallbackQuery) {
          next.mapsEmbedUrl = buildMapsEmbedUrl(fallbackQuery);
        }
      }
      await updateCompany(next);
      setSavingMsg("Pengaturan tersimpan.");
      setTimeout(() => setSavingMsg(""), 2500);
    } catch (err) {
      setSavingErr(err.message || "Gagal menyimpan.");
    }
  };

  const applyMapsDefault = () => {
    const query =
      draft.mapsPlaceQuery?.trim() || DEFAULT_MAPS_PLACE_QUERY;
    setDraft((d) => ({
      ...d,
      mapsPlaceQuery: query,
      mapsEmbedUrl: buildMapsEmbedUrl(query),
    }));
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={onSave}
        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900">Identitas Perusahaan</h2>
          <p className="text-sm text-slate-600">
            Ditampilkan di seluruh website (footer, kontak, katalog PDF).
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <Field
            label="Nama Perusahaan"
            value={draft.name}
            onChange={(v) => update("name", v)}
            required
          />
          <Field
            label="Nama Singkat / Brand"
            value={draft.shortName}
            onChange={(v) => update("shortName", v)}
            hint="Dipakai di logo & footer"
          />
          <Field
            label="Tagline"
            value={draft.tagline}
            onChange={(v) => update("tagline", v)}
            className="md:col-span-2"
          />
          <Field
            label="Telepon"
            value={draft.phone}
            onChange={(v) => update("phone", v)}
          />
          <Field
            label="WhatsApp"
            value={draft.whatsapp}
            onChange={(v) => update("whatsapp", v)}
            hint="Nomor untuk tombol WhatsApp (tanpa spasi/tanda)"
          />
          <Field
            label="Email"
            value={draft.email}
            type="email"
            onChange={(v) => update("email", v)}
          />
          <Field
            label="Jam Operasional"
            value={draft.hours}
            onChange={(v) => update("hours", v)}
          />
          <div className="md:col-span-2">
            <label htmlFor={addressId} className="block text-sm font-medium text-slate-700 mb-1">
              Alamat
            </label>
            <textarea
              id={addressId}
              rows="3"
              value={draft.address}
              onChange={(e) => update("address", e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
            />
          </div>
        </div>

        <hr className="border-slate-200" />

        <div>
          <h2 className="text-lg font-bold text-slate-900">Tentang Kami (Katalog PDF)</h2>
          <p className="text-sm text-slate-600">
            Tampil di halaman "Tentang Kami / About Us" pada{" "}
            <a href="/katalog" target="_blank" rel="noreferrer" className="text-primary-700 hover:underline">
              katalog
            </a>
            . Kosongkan satu bahasa untuk menyembunyikannya; kosongkan keduanya
            untuk menghapus halaman itu dari katalog.
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <TextArea
            label="Bahasa Indonesia"
            value={draft.aboutId}
            onChange={(v) => update("aboutId", v)}
          />
          <TextArea
            label="English"
            value={draft.aboutEn}
            onChange={(v) => update("aboutEn", v)}
          />
        </div>

        <hr className="border-slate-200" />

        <div>
          <h2 className="text-lg font-bold text-slate-900">YouTube Section</h2>
          <p className="text-sm text-slate-600">
            URL video / playlist / channel. Section akan otomatis menampilkan
            embed yang sesuai.
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Field
            label="URL YouTube"
            value={draft.youtubeUrl}
            onChange={(v) => update("youtubeUrl", v)}
            hint="Contoh: https://www.youtube.com/watch?v=XXXXXXXX"
            className="md:col-span-2"
          />
          <Field
            label="Judul Section"
            value={draft.youtubeSectionTitle}
            onChange={(v) => update("youtubeSectionTitle", v)}
          />
          <Field
            label="Subjudul Section"
            value={draft.youtubeSectionSubtitle}
            onChange={(v) => update("youtubeSectionSubtitle", v)}
          />
        </div>

        <hr className="border-slate-200" />

        <div>
          <h2 className="text-lg font-bold text-slate-900">Google Maps</h2>
          <p className="text-sm text-slate-600">
            Pin di footer dibuat dari "Maps Place Query". Gunakan nama
            tempat yang sudah terdaftar di Google Maps (mis.{" "}
            <code>{DEFAULT_MAPS_PLACE_QUERY}</code>) supaya marker tampil
            dengan label yang benar. Kalau perlu kontrol penuh, paste
            <code> src</code> embed dari Google Maps (menu Share, lalu Embed a
            map).
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Field
            label="Maps Share URL (untuk tombol Buka peta)"
            value={draft.mapsShareUrl}
            onChange={(v) => update("mapsShareUrl", v)}
            className="md:col-span-2"
          />
          <Field
            label="Maps Place Query (nama tempat di Google Maps)"
            value={draft.mapsPlaceQuery}
            onChange={(v) => update("mapsPlaceQuery", v)}
            hint="Pin akan dijatuhkan ke tempat dengan nama persis ini di Google Maps."
            className="md:col-span-2"
          />
          <div className="md:col-span-2">
            <div className="flex items-baseline justify-between mb-1">
              <label htmlFor={embedId} className="block text-sm font-medium text-slate-700">
                Maps Embed URL (iframe src)
              </label>
              <button
                type="button"
                onClick={applyMapsDefault}
                className="text-xs font-semibold text-primary-700 hover:underline"
              >
                Pakai default dari Place Query
              </button>
            </div>
            <input
              id={embedId}
              type="text"
              value={draft.mapsEmbedUrl || ""}
              onChange={(e) => update("mapsEmbedUrl", e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
            />
            <p className="mt-1 text-xs text-slate-600">
              Kosongkan untuk auto-rebuild dari Place Query saat disimpan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold"
          >
            Simpan Pengaturan
          </button>
          {savingMsg && (
            <span role="status" className="text-sm text-emerald-800">{savingMsg}</span>
          )}
          {savingErr && (
            <span role="alert" className="text-sm text-red-700">{savingErr}</span>
          )}
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
  hint,
  className = "",
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">
        {label}
        {required && <span className="text-primary-600"> *</span>}
      </label>
      <input
        id={id}
        type={type}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
      />
      {hint && <p className="mt-1 text-xs text-slate-600">{hint}</p>}
    </div>
  );
}

function TextArea({ label, value, onChange, rows = 5 }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
      />
    </div>
  );
}

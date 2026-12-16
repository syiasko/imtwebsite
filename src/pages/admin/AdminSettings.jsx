import { useEffect, useId, useState } from "react";
import Field, { Label, SectionTitle, inputClass } from "../../components/Field";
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
        Hanya role <strong>Admin</strong> yang dapat mengubah Company Setting.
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
    <form
      onSubmit={onSave}
      className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6"
    >
      <SectionTitle hint="Tampil di footer, halaman Kontak, dan katalog PDF.">
        Identitas Perusahaan
      </SectionTitle>
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Nama Perusahaan" value={draft.name} onChange={(v) => update("name", v)} required />
        <Field
          label="Nama Singkat / Brand"
          value={draft.shortName}
          onChange={(v) => update("shortName", v)}
          hint="Dipakai di logo dan footer."
        />
        <Field
          label="Tagline"
          value={draft.tagline}
          onChange={(v) => update("tagline", v)}
          className="md:col-span-2"
        />
        <Field label="Telepon" value={draft.phone} onChange={(v) => update("phone", v)} />
        <Field
          label="WhatsApp"
          value={draft.whatsapp}
          onChange={(v) => update("whatsapp", v)}
          hint="Nomor untuk tombol WhatsApp, angka saja (mis. 6281234567890)."
        />
        <Field label="Email" type="email" value={draft.email} onChange={(v) => update("email", v)} />
        <Field label="Jam Operasional" value={draft.hours} onChange={(v) => update("hours", v)} />
        <Field
          label="Alamat"
          rows="3"
          value={draft.address}
          onChange={(v) => update("address", v)}
          className="md:col-span-2"
        />
      </div>

      <hr className="border-slate-200" />

      <SectionTitle hint="Halaman Tentang Kami di katalog PDF. Bahasa yang kosong memakai teks bahasa lainnya; kosongkan keduanya untuk menghilangkan halaman itu.">
        Tentang Kami di{" "}
        <a href="/katalog" target="_blank" rel="noreferrer" className="text-primary-700 hover:underline">
          Katalog
        </a>
      </SectionTitle>
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Bahasa Indonesia" rows="5" value={draft.aboutId} onChange={(v) => update("aboutId", v)} />
        <Field label="English" rows="5" value={draft.aboutEn} onChange={(v) => update("aboutEn", v)} />
      </div>

      <hr className="border-slate-200" />

      <SectionTitle hint="Bisa URL video, playlist, atau channel; tampilannya menyesuaikan otomatis.">
        YouTube
      </SectionTitle>
      <div className="grid md:grid-cols-2 gap-4">
        <Field
          label="URL YouTube"
          value={draft.youtubeUrl}
          onChange={(v) => update("youtubeUrl", v)}
          placeholder="https://www.youtube.com/watch?v=..."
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

      <SectionTitle hint="Peta di footer dan halaman Kontak.">Google Maps</SectionTitle>
      <div className="grid gap-4">
        <Field
          label="Link Share"
          value={draft.mapsShareUrl}
          onChange={(v) => update("mapsShareUrl", v)}
          hint="Dibuka oleh tombol Buka peta."
        />
        <Field
          label="Nama Tempat (Place Query)"
          value={draft.mapsPlaceQuery}
          onChange={(v) => update("mapsPlaceQuery", v)}
          placeholder={DEFAULT_MAPS_PLACE_QUERY}
          hint="Tulis persis seperti nama tempat di Google Maps supaya pin tampil dengan label yang benar."
        />
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <Label
              htmlFor={embedId}
              hint="Kosongkan untuk dibuat otomatis dari Nama Tempat saat disimpan. Untuk kontrol penuh, paste src dari Google Maps (Share, lalu Embed a map)."
            >
              Embed URL
            </Label>
            <button
              type="button"
              onClick={applyMapsDefault}
              className="text-xs font-semibold text-primary-700 hover:underline"
            >
              Buat dari Nama Tempat
            </button>
          </div>
          <input
            id={embedId}
            type="text"
            value={draft.mapsEmbedUrl || ""}
            onChange={(e) => update("mapsEmbedUrl", e.target.value)}
            className={inputClass}
          />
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
  );
}

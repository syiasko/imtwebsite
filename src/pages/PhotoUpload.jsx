import { useEffect, useId, useState } from "react";
import { putFile } from "../lib/api";
import { formatBytes, preparePhoto } from "../utils/imageCompression";

// Upload page opened from a link the AI made with create_photo_upload_link
// (chat apps cannot pass attached photos to tools). The signed ticket in the
// URL fragment names the vehicle; no login is needed. Photos are compressed
// here like in the panel, then attached to the vehicle in one step.

const media = async (body) => {
  const res = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Permintaan gagal (${res.status}).`);
  return json;
};

export default function PhotoUpload() {
  // Read once: the fragment never reaches server logs or Referer headers.
  const [ticket] = useState(() => window.location.hash.slice(1));
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [done, setDone] = useState(null);
  const inputId = useId();

  const loadInfo = () =>
    media({ action: "ticket-info", ticket })
      .then(setInfo)
      .catch((err) => setError(err.message));

  useEffect(() => {
    if (!ticket) {
      setError("Link upload tidak lengkap. Minta link baru ke AI.");
      return;
    }
    loadInfo();
  }, [ticket]);

  const room = info ? info.max - info.photos : 0;

  const onFiles = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setError("");
    setDone(null);
    if (files.length > room) {
      setError(`Unit ini masih bisa menampung ${room} foto lagi. Pilih maksimal ${room} file.`);
      return;
    }
    const keys = [];
    let saved = 0;
    try {
      for (const [i, file] of files.entries()) {
        setProgress({ current: i + 1, total: files.length, name: file.name });
        const photo = await preparePhoto(file);
        const { key, url, urlSm } = await media({ action: "ticket-presign", ticket });
        await Promise.all([putFile(url, photo.full, "image/jpeg"), putFile(urlSm, photo.small, "image/jpeg")]);
        keys.push(key);
        saved += Math.max(0, photo.originalSize - photo.finalSize);
      }
      const result = await media({ action: "ticket-attach", ticket, keys });
      setDone({ added: result.added, saved });
      await loadInfo();
    } catch (err) {
      setError(`Gagal mengunggah: ${err.message}`);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Upload foto unit</h1>
        {info ? (
          <>
            <p className="mt-2 text-sm text-slate-600">
              Foto untuk <strong className="text-slate-900">{info.vehicle}</strong>.
              Sekarang {info.photos} dari {info.max} foto. Foto otomatis dikompres
              dan langsung tayang di website.
            </p>
            {room > 0 ? (
              <label
                htmlFor={inputId}
                className={`mt-6 flex items-center justify-center w-full px-5 py-3 rounded-lg font-semibold text-white focus-within:ring-2 focus-within:ring-primary-600 focus-within:ring-offset-2 ${
                  progress ? "bg-primary-600/60 cursor-wait" : "bg-primary-600 hover:bg-primary-700 cursor-pointer"
                }`}
              >
                {progress
                  ? `Mengunggah ${progress.current} dari ${progress.total}...`
                  : "Pilih foto"}
                <input
                  id={inputId}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={!!progress}
                  onChange={onFiles}
                  className="sr-only"
                />
              </label>
            ) : (
              <p className="mt-6 text-sm text-slate-700">
                Unit ini sudah punya {info.max} foto. Minta AI menghapus sebagian
                dulu kalau mau menambah.
              </p>
            )}
          </>
        ) : (
          !error && (
            <p role="status" className="mt-4 text-sm text-slate-600">
              Memuat...
            </p>
          )
        )}
        {done && (
          <p role="status" className="mt-4 text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded">
            {done.added} foto ditambahkan
            {done.saved > 0 ? ` (hemat ${formatBytes(done.saved)} dari kompresi)` : ""}.
            Kembali ke chat dan beri tahu AI bahwa fotonya sudah diunggah.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

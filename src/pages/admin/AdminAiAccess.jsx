import { useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useData } from "../../context/DataContext";
import { useToast } from "../../context/ToastContext";
import Field, { Label, SectionTitle, inputClass } from "../../components/Field";
import InfoTip from "../../components/InfoTip";
import { ConfirmDialog } from "../../components/Modal";
import {
  createAiToken,
  deleteAiToken,
  fetchAiTokens,
  subscribeChanges,
} from "../../lib/api";
import { ACTIVE_WINDOW_MS, generateToken } from "../../utils/aiToken";

const EXPIRY_OPTIONS = [
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "365", label: "1 tahun" },
  { value: "", label: "Tidak ada" },
];

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dayFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

// Token page for the hosted MCP endpoint: every user creates tokens that act
// as themselves; admins also see and can revoke everyone else's.
export default function AdminAiAccess() {
  const { uid, isAdmin } = useAuth();
  const { users } = useData();
  const toast = useToast();
  const [tokens, setTokens] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const expiryId = useId();

  // The database policies already limit editors to their own tokens.
  useEffect(() => {
    const load = () =>
      fetchAiTokens()
        .then((rows) => {
          setTokens(rows);
          setLoadError("");
        })
        .catch((err) => setLoadError(err.message || "Gagal memuat token."));
    load();
    return subscribeChanges(["ai_tokens"], load);
  }, [uid, isAdmin]);

  // Keep the "Aktif" badges honest without a reload.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30 * 1000);
    return () => clearInterval(t);
  }, []);

  const endpoint = `${window.location.origin}/api/mcp`;
  const ownerName = (id) =>
    id === uid
      ? "Anda"
      : users.find((u) => u.id === id)?.username || "user dihapus";

  const rows = useMemo(
    () =>
      [...(tokens || [])].sort((a, b) =>
        (b.lastUsedAt || b.createdAt || "").localeCompare(a.lastUsedAt || a.createdAt || "")
      ),
    [tokens]
  );
  const activeCount = rows.filter(
    (t) => t.lastUsedAt && now - Date.parse(t.lastUsedAt) < ACTIVE_WINDOW_MS
  ).length;

  const onCreate = async (e) => {
    e.preventDefault();
    const label = name.trim();
    if (!label) return;
    setCreating(true);
    try {
      const { id, token, prefix, tokenHash } = await generateToken();
      const createdAt = new Date();
      const expiresAt = expiry
        ? new Date(createdAt.getTime() + Number(expiry) * 86400000).toISOString()
        : null;
      await createAiToken({ id, uid, name: label, prefix, tokenHash, expiresAt });
      setTokens(await fetchAiTokens());
      setCreated({ name: label, token });
      setName("");
    } catch (err) {
      toast.error("Gagal membuat token: " + (err?.message || ""));
    } finally {
      setCreating(false);
    }
  };

  const onRevoke = async () => {
    const t = confirmRevoke;
    setConfirmRevoke(null);
    if (!t) return;
    try {
      await deleteAiToken(t.id);
      setTokens((prev) => prev?.filter((x) => x.id !== t.id) || prev);
      toast.info(`Token "${t.name}" dicabut.`);
    } catch (err) {
      toast.error("Gagal mencabut token: " + (err?.message || ""));
    }
  };

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} disalin.`);
    } catch {
      toast.error("Tidak bisa menyalin. Pilih teksnya lalu salin manual.");
    }
  };

  const status = (t) => {
    if (t.expiresAt && Date.parse(t.expiresAt) < now) {
      return <span className="text-red-700 font-medium">Kedaluwarsa</span>;
    }
    if (!t.lastUsedAt) return <span className="text-slate-600">Belum dipakai</span>;
    const active = now - Date.parse(t.lastUsedAt) < ACTIVE_WINDOW_MS;
    return (
      <span className="inline-flex items-center gap-1.5">
        {active && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Aktif
          </span>
        )}
        <span className="text-slate-700">{dateFmt.format(new Date(t.lastUsedAt))}</span>
      </span>
    );
  };

  const claudeCmd = `claude mcp add --transport http imt-admin ${endpoint} --header "Authorization: Bearer <TOKEN>"`;
  const codexToml = `[mcp_servers.imt-admin]
url = "${endpoint}"
bearer_token_env_var = "IMT_MCP_TOKEN"`;

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <SectionTitle hint="Kelola kategori, unit, foto, pesan, dan pengaturan lewat chat AI. Login dengan akun panel lalu klik Izinkan; AI bertindak sebagai akun Anda sesuai role. Contoh: &quot;Tambah unit Ambulance 4x4 di Public Service Vehicles&quot;. Untuk foto, AI memberi link upload.">
          Hubungkan aplikasi chat
        </SectionTitle>
        <Snippet label="URL server MCP" text={endpoint} onCopy={copy} />
        <dl className="grid md:grid-cols-3 gap-x-6 gap-y-3 text-sm text-slate-700">
          <div>
            <dt className="font-semibold text-slate-900">ChatGPT</dt>
            <dd>Settings › Apps &amp; Connectors › Advanced: aktifkan Developer mode, lalu Create connector (OAuth).</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Claude</dt>
            <dd>Settings › Connectors › Add custom connector, lalu Connect.</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Gemini CLI</dt>
            <dd>
              <code className="font-mono text-xs break-all">gemini mcp add -t http imt-admin {endpoint}</code>
              , lalu <code className="font-mono text-xs">/mcp auth imt-admin</code>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 min-w-0 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="font-semibold text-slate-900">
              {isAdmin ? "Koneksi semua pengguna" : "Koneksi Anda"}
            </h3>
            {activeCount > 0 && (
              <span className="text-sm text-slate-600">{activeCount} aktif sekarang</span>
            )}
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left px-5 py-3">Nama</th>
                  {isAdmin && <th className="text-left px-5 py-3">Pemilik</th>}
                  <th className="text-left px-5 py-3">Agent</th>
                  <th className="text-left px-5 py-3">Terakhir dipakai</th>
                  <th className="text-left px-5 py-3">Kedaluwarsa</th>
                  <th className="px-5 py-3">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{t.name}</p>
                      <p className="font-mono text-xs text-slate-600">{t.prefix}...</p>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3 text-slate-700">{ownerName(t.uid)}</td>
                    )}
                    <td className="px-5 py-3 text-slate-700">
                      {t.lastClient || <span className="text-slate-500">Belum diketahui</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{status(t)}</td>
                    <td className="px-5 py-3 text-slate-700 whitespace-nowrap">
                      {t.expiresAt ? dayFmt.format(new Date(t.expiresAt)) : "Tidak ada"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => setConfirmRevoke(t)}
                        className="text-sm font-medium text-slate-600 hover:text-red-700"
                      >
                        Cabut
                      </button>
                    </td>
                  </tr>
                ))}
                {tokens && rows.length === 0 && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="px-5 py-10 text-center text-slate-600">
                      Belum ada koneksi.
                    </td>
                  </tr>
                )}
                {!tokens && !loadError && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="px-5 py-10 text-center text-slate-600">
                      Memuat token...
                    </td>
                  </tr>
                )}
                {loadError && (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} role="alert" className="px-5 py-10 text-center text-red-700">
                      {loadError}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <form
          onSubmit={onCreate}
          className="bg-white rounded-2xl border border-slate-200 p-5 h-fit space-y-4"
        >
          <SectionTitle as="h3" hint="Untuk AI agent di komputer (Claude Code, Codex, Cursor). Aplikasi chat tidak perlu token.">
            Token baru
          </SectionTitle>
          <Field
            label="Nama"
            value={name}
            onChange={setName}
            maxLength={80}
            required
            placeholder="Claude Code di laptop kantor"
          />
          <div>
            <Label htmlFor={expiryId}>Kedaluwarsa</Label>
            <select
              id={expiryId}
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className={`${inputClass} bg-white`}
            >
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="w-full px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold disabled:opacity-60"
          >
            {creating ? "Membuat..." : "Buat token"}
          </button>

          {created && (
            <div role="status" className="rounded-lg border border-secondary-500 bg-secondary-50 p-3 space-y-2">
              <p className="text-sm font-semibold text-slate-900">
                Token "{created.name}" dibuat
              </p>
              <p className="text-xs text-slate-700">Salin sekarang, token hanya ditampilkan sekali.</p>
              <code className="block break-all rounded bg-white border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-900">
                {created.token}
              </code>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => copy(created.token, "Token")}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-sm font-semibold"
                >
                  Salin token
                </button>
                <button
                  type="button"
                  onClick={() => setCreated(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-white"
                >
                  Sudah disalin
                </button>
              </div>
            </div>
          )}
        </form>
      </div>


      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <SectionTitle as="h3" hint="Agent lain: pakai URL server MCP di atas dengan header Authorization: Bearer <token>. Token yang dicabut langsung berhenti bekerja.">
          AI agent di komputer
        </SectionTitle>
        <Snippet label="Claude Code" hint="Ganti <TOKEN> dengan token Anda." text={claudeCmd} onCopy={copy} />
        <Snippet
          label="Codex CLI"
          hint="Tambahkan ke ~/.codex/config.toml; simpan token di env IMT_MCP_TOKEN."
          text={codexToml}
          onCopy={copy}
        />
      </section>

      <ConfirmDialog
        open={!!confirmRevoke}
        tone="danger"
        title="Cabut token?"
        description={
          confirmRevoke
            ? `Agent yang memakai token "${confirmRevoke.name}" langsung kehilangan akses. Tindakan ini tidak bisa dibatalkan.`
            : ""
        }
        confirmLabel="Cabut token"
        cancelLabel="Batal"
        onConfirm={onRevoke}
        onCancel={() => setConfirmRevoke(null)}
      />
    </div>
  );
}

function Snippet({ label, hint, text, onCopy }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-sm text-slate-600">
        {label}
        {hint && <InfoTip>{hint}</InfoTip>}
      </div>
      <div className="flex items-start gap-2">
        <pre className="flex-1 min-w-0 overflow-x-auto rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900">
          {text}
        </pre>
        <button
          type="button"
          onClick={() => onCopy(text, label)}
          className="shrink-0 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Salin
        </button>
      </div>
    </div>
  );
}

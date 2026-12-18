import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoginForm from "../components/LoginForm";
import { getIdToken } from "../lib/firebaseAuth";

// Login and consent screen for chat apps connecting to the MCP endpoint over
// OAuth (api/oauth/[op].js). The app opens this page; after "Izinkan" the
// server issues a one-time code and we send the browser back to the app.

const post = async (op, body, withAuth = false) => {
  const token = withAuth ? await getIdToken() : null;
  const res = await fetch(`/api/oauth/${op}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error_description || json.error || `Permintaan gagal (${res.status}).`);
  return json;
};

const CAN_DO = [
  "Melihat, menambah, mengubah, dan menghapus kategori serta unit kendaraan",
  "Mengunggah dan mengatur foto unit",
  "Membaca pesan kontak dan mengubah statusnya",
  "Khusus admin: Company Setting, greeting signage, dan pengguna panel",
];

// Where "Izinkan" sends the one-time code. Anyone can register a client with
// any name, so the destination is what tells a real chat app from a fake one.
const KNOWN_HOSTS = [
  "claude.ai",
  "claude.com",
  "chatgpt.com",
  "chat.openai.com",
  "gemini.google.com",
  "localhost",
  "127.0.0.1",
  "[::1]",
];

// Desktop editors that receive the code through their own URL scheme.
const KNOWN_SCHEMES = ["claude", "cursor", "vscode", "vscode-insiders", "windsurf"];

const destinationOf = (redirectUri) => {
  try {
    const url = new URL(redirectUri);
    const scheme = url.protocol.slice(0, -1);
    if (scheme !== "https" && scheme !== "http") {
      return { label: `aplikasi ${scheme}:// di perangkat ini`, known: KNOWN_SCHEMES.includes(scheme) };
    }
    const host = url.hostname;
    const known = KNOWN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    return { label: url.host, known };
  } catch {
    return { label: redirectUri, known: false };
  }
};

export default function OAuthAuthorize() {
  const { search } = useLocation();
  const { status, username, role, signOut } = useAuth();
  const params = useMemo(() => Object.fromEntries(new URLSearchParams(search)), [search]);
  const [client, setClient] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const destination = useMemo(() => destinationOf(params.redirect_uri || ""), [params]);

  useEffect(() => {
    if (params.response_type !== "code" || !params.client_id || !params.redirect_uri) {
      setError("Link otorisasi tidak lengkap. Mulai lagi dari aplikasi AI Anda.");
      return;
    }
    post("describe", { client_id: params.client_id, redirect_uri: params.redirect_uri })
      .then((r) => setClient(r.clientName))
      .catch((err) => setError(err.message));
  }, [params]);

  // Only reached after describe confirmed redirect_uri belongs to the client.
  const backToApp = (extra) => {
    const url = new URL(params.redirect_uri);
    Object.entries(extra).forEach(([k, v]) => url.searchParams.set(k, v));
    if (params.state) url.searchParams.set("state", params.state);
    window.location.assign(url.toString());
  };

  const onAllow = async () => {
    setBusy(true);
    setError("");
    try {
      const { redirect } = await post(
        "approve",
        {
          client_id: params.client_id,
          redirect_uri: params.redirect_uri,
          code_challenge: params.code_challenge,
          code_challenge_method: params.code_challenge_method,
          state: params.state,
          resource: params.resource,
        },
        true
      );
      window.location.assign(redirect);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const onDeny = () => backToApp({ error: "access_denied" });

  let body;
  if (error && !client) {
    body = (
      <p role="alert" className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded">
        {error}
      </p>
    );
  } else if (!client || status === "loading") {
    body = (
      <p role="status" className="mt-4 text-sm text-slate-600">
        Memuat...
      </p>
    );
  } else if (status === "signedOut") {
    body = (
      <>
        <p className="mt-2 text-sm text-slate-600">
          <strong className="text-slate-900">{client}</strong> ingin terhubung ke
          panel admin website. Masuk dengan akun panel Anda untuk melanjutkan.
        </p>
        <LoginForm />
      </>
    );
  } else if (status === "noAccess") {
    body = (
      <>
        <p role="alert" className="mt-2 text-sm text-slate-600">
          Akun ini sudah tidak terdaftar sebagai pengguna panel.
        </p>
        <button
          type="button"
          onClick={signOut}
          className="mt-6 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
        >
          Ganti akun
        </button>
      </>
    );
  } else {
    body = (
      <>
        <p className="mt-2 text-sm text-slate-600">
          <strong className="text-slate-900">{client}</strong> akan mengelola konten
          website sebagai <strong className="text-slate-900">{username}</strong> ({role}).
          Perubahan yang dibuat lewat chat langsung tayang di website.
        </p>
        <p className="mt-3 text-sm text-slate-700">
          Setelah diizinkan, Anda diarahkan ke{" "}
          <strong className="text-slate-900 break-all">{destination.label}</strong>.
        </p>
        {!destination.known && (
          <p role="alert" className="mt-3 text-sm text-amber-900 bg-amber-50 border border-amber-300 px-3 py-2 rounded">
            Alamat ini bukan aplikasi AI yang dikenal. Izinkan hanya jika Anda sendiri
            yang baru saja menghubungkan aplikasi tersebut. Nama aplikasi bisa dipalsukan;
            alamatnya tidak.
          </p>
        )}
        <ul className="mt-4 space-y-1.5 text-sm text-slate-700 list-disc pl-5">
          {CAN_DO.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-600">
          Akses ini muncul di panel admin, menu Akses AI, dan bisa dicabut kapan saja.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onAllow}
            disabled={busy}
            className="px-5 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold disabled:opacity-60"
          >
            {busy ? "Menghubungkan..." : "Izinkan"}
          </button>
          <button
            type="button"
            onClick={onDeny}
            disabled={busy}
            className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
          >
            Tolak
          </button>
          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="ml-auto text-sm text-slate-600 hover:text-primary-700"
          >
            Bukan {username}? Ganti akun
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 max-w-md">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Hubungkan aplikasi AI</h1>
        {body}
      </div>
    </div>
  );
}

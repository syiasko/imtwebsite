import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useData } from "../context/DataContext";
import { authErrorMessage, useAuth } from "../context/AuthContext";

export const ADMIN_BASE_PATH = "/dapurnyaimt";

export const useIsAdmin = () => useAuth().isAdmin;

export default function Admin() {
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const { status, username, role, isAdmin, signIn, signOut } = useAuth();
  const {
    categories,
    vehicles,
    users,
    messages,
    loading,
    firestoreError,
  } = useData();
  const unreadMessages = messages.filter(
    (m) => (m.status || "New") === "New"
  ).length;
  const { pathname } = useLocation();

  const onLogin = async (e) => {
    e.preventDefault();
    setVerifying(true);
    setError("");
    try {
      const fd = new FormData(e.currentTarget);
      const name = (fd.get("username") || "").toString().trim().toLowerCase();
      const pwd = (fd.get("password") || "").toString();
      if (!/^[a-z0-9._-]+$/.test(name)) {
        setError("Username atau password salah.");
        return;
      }
      await signIn(name, pwd);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setVerifying(false);
    }
  };

  if (loading || status === "loading") {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-slate-500">
        Memuat data...
      </div>
    );
  }

  if (status === "noAccess") {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <div role="alert" className="bg-white rounded-2xl border border-slate-200 p-8">
          <h1 className="text-xl font-bold text-slate-900">Akun tidak punya akses</h1>
          <p className="mt-2 text-sm text-slate-600">
            Akun ini sudah tidak terdaftar sebagai pengguna panel. Hubungi
            admin untuk mengaktifkannya lagi.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-6 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white font-semibold"
          >
            Logout
          </button>
        </div>
      </div>
    );
  }

  if (status !== "signedIn") {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Admin Panel</h1>
          <p className="mt-2 text-sm text-slate-600">
            Masuk untuk mengelola kategori, kendaraan, pengguna, dan pengaturan
            website.
          </p>
          <form onSubmit={onLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                name="username"
                autoFocus
                autoComplete="username"
                autoCapitalize="none"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
              />
            </div>
            {error && (
              <p className="text-sm text-primary-700 bg-primary-50 px-3 py-2 rounded">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={verifying}
              className="w-full px-5 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold disabled:opacity-60"
            >
              {verifying ? "Memverifikasi..." : "Masuk"}
            </button>
          </form>
          <Link
            to="/"
            className="mt-4 inline-block text-sm text-slate-500 hover:text-primary-700"
          >
            ← Kembali ke beranda
          </Link>
        </div>
      </div>
    );
  }

  const tabClass = ({ isActive }) =>
    `px-4 py-2 rounded-lg text-sm font-medium ${
      isActive
        ? "bg-primary-600 text-white"
        : "bg-white text-slate-700 border border-slate-200 hover:border-primary-300"
    }`;

  const isOverview =
    pathname === ADMIN_BASE_PATH || pathname === `${ADMIN_BASE_PATH}/`;

  return (
    <div className="container mx-auto px-4 py-10">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-700">
            Admin
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Panel Pengelolaan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Login sebagai{" "}
            <span className="font-mono font-semibold text-slate-900">
              {username}
            </span>{" "}
            <span
              className={`inline-block ml-1 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded ${
                isAdmin
                  ? "bg-primary-50 text-primary-700"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {role}
            </span>
            . Data tersimpan di Firestore.
          </p>
        </div>
        <div className="flex gap-2">
          <NavLink
            to={`${ADMIN_BASE_PATH}/akun`}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Ganti password
          </NavLink>
          <button
            onClick={signOut}
            className="px-3 py-2 rounded-lg text-sm font-medium bg-slate-900 text-white hover:bg-slate-700"
          >
            Logout
          </button>
        </div>
      </div>

      {firestoreError && (
        <div className="mt-4 rounded-lg border border-secondary-300 bg-secondary-50 px-4 py-3 text-sm text-secondary-900">
          ⚠ Firestore: {firestoreError.message || "Subscription error"}.
          Periksa Firestore rules di Firebase Console.
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <NavLink to={ADMIN_BASE_PATH} end className={tabClass}>
          Ringkasan
        </NavLink>
        <NavLink to={`${ADMIN_BASE_PATH}/kategori`} className={tabClass}>
          Kategori ({categories.length})
        </NavLink>
        <NavLink to={`${ADMIN_BASE_PATH}/kendaraan`} className={tabClass}>
          Kendaraan ({vehicles.length})
        </NavLink>
        <NavLink to={`${ADMIN_BASE_PATH}/pesan`} className={tabClass}>
          <span className="inline-flex items-center gap-1.5">
            Pesan Kontak ({messages.length})
            {unreadMessages > 0 && (
              <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 text-[10px] font-bold text-white bg-secondary-500 rounded-full">
                {unreadMessages}
              </span>
            )}
          </span>
        </NavLink>
        {isAdmin && (
          <NavLink to={`${ADMIN_BASE_PATH}/pengguna`} className={tabClass}>
            Pengguna ({users.length})
          </NavLink>
        )}
        {isAdmin && (
          <NavLink to={`${ADMIN_BASE_PATH}/greeting`} className={tabClass}>
            Greeting
          </NavLink>
        )}
        {isAdmin && (
          <NavLink to={`${ADMIN_BASE_PATH}/pengaturan`} className={tabClass}>
            Company Setting
          </NavLink>
        )}
      </div>

      <div className="mt-8">{isOverview ? <Overview /> : <Outlet />}</div>
    </div>
  );
}

function Overview() {
  const { categories, vehicles, users, greeting } = useData();
  const isAdmin = useIsAdmin();
  return (
    <div className={`grid gap-6 ${isAdmin ? "md:grid-cols-4 lg:grid-cols-5" : "md:grid-cols-3"}`}>
      <StatCard label="Total Kategori" value={categories.length} />
      <StatCard label="Total Kendaraan" value={vehicles.length} />
      {isAdmin && (
        <StatCard label="Total Pengguna" value={users.length} />
      )}
      {isAdmin && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Status Greeting Live
            </p>
            <div className="mt-2 flex items-center gap-2">
              <span className={`h-3 w-3 rounded-full ${greeting?.isActive ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
              <p className="text-2xl font-bold text-slate-900">
                {greeting?.isActive ? "Aktif" : "Nonaktif"}
              </p>
            </div>
          </div>
          <Link
            to={`${ADMIN_BASE_PATH}/greeting`}
            className="mt-2 text-xs font-semibold text-primary-600 hover:underline"
          >
            Kelola Greeting →
          </Link>
        </div>
      )}
      <StatCard
        label="Rata-rata Unit / Kategori"
        value={
          categories.length === 0
            ? 0
            : (vehicles.length / categories.length).toFixed(1)
        }
      />
      <div className={`bg-white rounded-2xl border border-slate-200 p-6 ${isAdmin ? "md:col-span-4 lg:col-span-5" : "md:col-span-3"}`}>
        <h2 className="font-semibold text-slate-900">Sebaran per Kategori</h2>
        <ul className="mt-4 space-y-3">
          {categories.map((c) => {
            const count = vehicles.filter((v) => v.categoryId === c.id).length;
            const pct = vehicles.length ? (count / vehicles.length) * 100 : 0;
            return (
              <li key={c.id}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-slate-700">{c.name}</span>
                  <span className="text-slate-500">{count} unit</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-600"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

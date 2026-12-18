import { useState } from "react";
import { authErrorMessage, useAuth } from "../context/AuthContext";

// Staff username/password login, used by the admin panel and the page where a
// chat app asks for access (/oauth/authorize).
export default function LoginForm() {
  const { signIn } = useAuth();
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);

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

  return (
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
        <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-primary-600"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 px-3 py-2 rounded">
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
    </form>);
}

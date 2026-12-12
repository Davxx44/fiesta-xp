"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, safeNext } from "@/lib/client";

export function LoginScreen() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      window.location.href = next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido entrar");
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <p className="mark">
        FIESTA <span>XP</span>
      </p>
      <h1 className="lede">La noche, en puntos.</h1>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>Nombre</span>
          <input name="username" autoComplete="username" autoCapitalize="words" required minLength={3} maxLength={20} />
        </label>
        <label className="field">
          <span>Contraseña</span>
          <input name="password" type="password" autoComplete="current-password" required minLength={6} />
        </label>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-acid" type="submit" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
      <p className="fine">
        ¿Aún no tienes ficha?{" "}
        <Link className="link" href="/register">
          Regístrate
        </Link>
      </p>
      <p className="fine">Bebe con responsabilidad.</p>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { api, compressImage } from "@/lib/client";

export function RegisterScreen() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const repeat = String(form.get("repeat") ?? "");
    if (password !== repeat) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("username", String(form.get("username") ?? ""));
      body.set("password", password);
      const photo = form.get("photo");
      if (photo instanceof File && photo.size > 0) {
        body.set("photo", await compressImage(photo));
      }
      await api("/api/auth/register", { method: "POST", body });
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido crear la cuenta");
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <p className="mark">
        FIESTA <span>XP</span>
      </p>
      <h1 className="lede">Crea tu ficha.</h1>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>Nombre</span>
          <input name="username" autoComplete="username" autoCapitalize="words" spellCheck={false} required minLength={3} maxLength={20} />
        </label>
        <label className="field">
          <span>Contraseña</span>
          <input name="password" type="password" autoComplete="new-password" required minLength={6} />
        </label>
        <label className="field">
          <span>Repite la contraseña</span>
          <input name="repeat" type="password" autoComplete="new-password" required minLength={6} />
        </label>
        <label className="field">
          <span>Foto (opcional)</span>
          <input
            name="photo"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              setPreview(file ? URL.createObjectURL(file) : null);
            }}
          />
        </label>
        {preview ? (
          <span className="avatar tier-magenta" style={{ ["--size" as string]: "88px", ["--face" as string]: "#ff3d86" }}>
            <span className="avatar-face">
              <img src={preview} alt="Vista previa de tu foto" />
            </span>
            <span className="avatar-ring" aria-hidden="true" />
          </span>
        ) : null}
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-acid" type="submit" disabled={busy}>
          {busy ? "Creando…" : "Crear cuenta"}
        </button>
      </form>
      <p className="fine">
        ¿Ya estás dentro?{" "}
        <Link className="link" href="/login">
          Entra
        </Link>
      </p>
      <p className="fine">Bebe con responsabilidad.</p>
    </div>
  );
}

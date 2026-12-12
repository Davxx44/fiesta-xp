"use client";

import { useState } from "react";
import { api, celebrateRank, compressImage, storeRank } from "@/lib/client";
import { formatXp } from "@/lib/format";
import type { Peer, PublicUser } from "@/lib/types";
import { Avatar } from "../avatar";
import { LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

type Account = { me: PublicUser; peers: Peer[] };
type Saved = { me: PublicUser; peers?: Peer[]; rankUp?: { name: string } | null };

export function PerfilScreen() {
  const { data, setData, error, loading, reload } = useGet<Account>("/api/me");
  const [nameError, setNameError] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [relError, setRelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [askOff, setAskOff] = useState(false);
  const [picking, setPicking] = useState(false);

  if (loading) return <Skeleton />;
  if (!data) return <LoadError message={error ?? "No se ha podido cargar tu perfil"} onRetry={reload} />;
  const { me, peers } = data;

  function apply(result: Saved, message: string) {
    storeRank(result.me.id, result.me.level);
    if (result.rankUp) celebrateRank(result.rankUp.name);
    setData((current) => ({
      me: result.me,
      peers: result.peers ?? current?.peers ?? [],
    }));
    setNotice(message);
  }

  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = String(new FormData(event.currentTarget).get("username") ?? "");
    setBusy("name");
    setNameError(null);
    try {
      const result = await api<Saved>("/api/me", { method: "PATCH", body: JSON.stringify({ username }) });
      apply(result, "Nombre actualizado.");
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "No se ha podido guardar");
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    const repeat = String(form.get("repeat") ?? "");
    if (newPassword !== repeat) {
      setPassError("Las contraseñas nuevas no coinciden.");
      return;
    }
    setBusy("pass");
    setPassError(null);
    try {
      const result = await api<Saved>("/api/me", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword }),
      });
      apply(result, "Contraseña actualizada.");
      event.currentTarget.reset();
    } catch (err) {
      setPassError(err instanceof Error ? err.message : "No se ha podido guardar");
    } finally {
      setBusy(null);
    }
  }

  async function savePhoto(file: File) {
    setBusy("photo");
    setPhotoError(null);
    try {
      const body = new FormData();
      body.set("photo", await compressImage(file));
      const result = await api<Saved>("/api/avatar", { method: "POST", body });
      apply(result, "Foto actualizada.");
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "No se ha podido guardar la foto");
    } finally {
      setBusy(null);
    }
  }

  async function saveRelationship(partnerId: string | null) {
    setBusy("rel");
    setRelError(null);
    try {
      const result = await api<Saved>("/api/relationship", {
        method: "POST",
        body: JSON.stringify({ partnerId }),
      });
      apply(result, partnerId ? "Estáis en relación." : "Relación quitada. El bonus se para.");
      setAskOff(false);
      setPicking(false);
    } catch (err) {
      setRelError(err instanceof Error ? err.message : "No se ha podido guardar");
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <>
      <p className="kicker">Tu ficha</p>
      <div className="profile-head">
        <label className="avatar-btn">
          <Avatar user={me} size={104} heart={Boolean(me.relationship)} tier={me.rank.tier} alt={`Foto de ${me.username}`} />
          <input
            type="file"
            accept="image/*"
            hidden
            aria-label="Cambiar foto"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void savePhoto(file);
              event.target.value = "";
            }}
          />
        </label>
        <h1 title={me.username}>{me.username}</h1>
        <p className={`tier-${me.rank.tier}`}>
          {me.rank.name} · {formatXp(me.xp)}
        </p>
        <p className="meta">Toca la foto para cambiarla</p>
        {photoError ? (
          <p className="alert" role="alert">
            {photoError}
          </p>
        ) : null}
      </div>
      {notice ? <p className="ok">{notice}</p> : null}

      <section className="section">
        <h2>Nombre</h2>
        <form className="stack" onSubmit={saveName}>
          <label className="field">
            <span>Nuevo nombre</span>
            <input name="username" defaultValue={me.username} autoComplete="username" minLength={3} maxLength={20} required />
          </label>
          {nameError ? (
            <p className="alert" role="alert">
              {nameError}
            </p>
          ) : null}
          <button className="btn btn-line" type="submit" disabled={busy !== null}>
            {busy === "name" ? "Guardando…" : "Guardar nombre"}
          </button>
        </form>
      </section>

      <section className="section">
        <h2>Contraseña</h2>
        <form className="stack" onSubmit={savePassword}>
          <label className="field">
            <span>Contraseña actual</span>
            <input name="currentPassword" type="password" autoComplete="current-password" required />
          </label>
          <label className="field">
            <span>Nueva contraseña</span>
            <input name="newPassword" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          <label className="field">
            <span>Repítela</span>
            <input name="repeat" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          {passError ? (
            <p className="alert" role="alert">
              {passError}
            </p>
          ) : null}
          <button className="btn btn-line" type="submit" disabled={busy !== null}>
            {busy === "pass" ? "Guardando…" : "Cambiar contraseña"}
          </button>
        </form>
      </section>

      <section className="section">
        <div className="switch-row">
          <div>
            <h2>En relación</h2>
            <p className="meta">
              {me.relationship
                ? `Con ${me.relationship.partnerName}. ${me.relationship.weeks > 0 ? `Bonus ${formatXp(me.relationship.bonusXp)} (${me.relationship.weeks} sem.)` : "El bonus de 20 XP llega al cumplir cada semana."}`
                : "Si lo activas, eliges pareja. Sin líos, y 20 XP por semana completa."}
            </p>
          </div>
          <button
            className={me.relationship ? "switch on" : "switch"}
            type="button"
            role="switch"
            aria-checked={Boolean(me.relationship)}
            aria-label="En relación"
            disabled={busy !== null}
            onClick={() => {
              if (me.relationship) {
                setPicking(false);
                setAskOff(true);
              } else {
                setAskOff(false);
                setPicking(true);
              }
            }}
          >
            <span />
          </button>
        </div>
        {askOff ? (
          <div className="stack" style={{ marginTop: 12 }}>
            <p>¿Quitamos la relación? El bonus semanal se para.</p>
            <button className="btn btn-acid" type="button" onClick={() => void saveRelationship(null)}>
              Sí, quitarla
            </button>
            <button className="btn btn-line" type="button" onClick={() => setAskOff(false)}>
              Cancelar
            </button>
          </div>
        ) : null}
        {picking && !me.relationship ? (
          <ul className="peers">
            {peers.length === 0 ? <li className="meta">Todavía no hay más gente registrada.</li> : null}
            {peers.map((peer) => (
              <li key={peer.id}>
                <button type="button" disabled={peer.taken || busy !== null} onClick={() => void saveRelationship(peer.id)}>
                  <Avatar user={peer} size={36} alt="" />
                  <span>
                    <strong>{peer.username}</strong>
                    {peer.taken ? <span className="meta"> · ya está en relación</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {relError ? (
          <p className="alert" role="alert">
            {relError}
          </p>
        ) : null}
      </section>

      <section className="section">
        <button className="btn btn-line" type="button" onClick={() => void logout()}>
          Cerrar sesión
        </button>
        <p className="fine">Bebe con responsabilidad.</p>
      </section>
    </>
  );
}

"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { ACTIONS } from "@/lib/game";
import type { AdminClaim, PublicUser } from "@/lib/types";
import { Avatar } from "../avatar";
import { Lightbox, LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

type Overview = { me: PublicUser; users: PublicUser[]; claims: AdminClaim[] };

export function AdminScreen() {
  const query = useGet<Overview>("/api/admin");
  const [reason, setReason] = useState<Record<string, string>>({});
  const [password, setPassword] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [proofType, setProofType] = useState<"todas" | AdminClaim["type"]>("todas");
  const [showAnnulled, setShowAnnulled] = useState(false);
  const [openProof, setOpenProof] = useState<{ url: string; claim: AdminClaim } | null>(null);

  if (query.loading) return <Skeleton />;
  if (!query.data) return <LoadError message={query.error ?? "No se ha podido abrir el panel"} onRetry={query.reload} />;

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setError(null);
    try {
      const next = await api<Overview>("/api/admin", { method: "POST", body: JSON.stringify(body) });
      query.setData(next);
      setConfirmId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido guardar");
    } finally {
      setBusy(null);
    }
  }

  const { users, claims, me } = query.data;

  return (
    <>
      <p className="kicker">Solo admins</p>
      <h1>Panel admin</h1>
      <p className="lede">Anula canjeos falsos, cierra un MVP y recupera contraseñas.</p>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <section className="section">
        <h2>Pruebas</h2>
        <div className="chips" role="tablist" aria-label="Tipo de prueba">
          {(["todas", "cerveza", "chupito", "cubata", "lio", "mvp"] as const).map((type) => {
            const count = claims.reduce((sum, claim) => {
              if (type !== "todas" && claim.type !== type) return sum;
              if (!showAnnulled && claim.annulment) return sum;
              return sum + claim.photoUrls.length;
            }, 0);
            const label = type === "todas" ? "Todas" : ACTIONS[type].label;
            return (
              <button key={type} className={proofType === type ? "chip on" : "chip"} type="button" onClick={() => setProofType(type)}>
                {label} {count}
              </button>
            );
          })}
        </div>
        <button className={showAnnulled ? "chip on" : "chip"} type="button" onClick={() => setShowAnnulled((value) => !value)}>
          {showAnnulled ? "Ocultar anulados" : "Ver anulados"}
        </button>
        <div className="proof-grid">
          {claims.flatMap((claim) =>
            claim.photoUrls.map((url, photoIndex) => ({ claim, url, photoIndex })),
          )
            .filter((tile) => (proofType === "todas" || tile.claim.type === proofType) && (showAnnulled || !tile.claim.annulment))
            .map((tile) => (
              <button key={`${tile.claim.id}-${tile.photoIndex}`} type="button" onClick={() => setOpenProof(tile)}>
                <img src={tile.url} alt="" />
                <span className="flag">{tile.claim.annulment ? "Anulado" : `x${tile.claim.quantity}`}</span>
              </button>
            ))}
        </div>
      </section>

      <section className="section">
        <h2>Canjeos</h2>
        {claims.length === 0 ? <p className="meta">Todavía no hay canjeos.</p> : null}
        <ul className="feed">
          {claims.map((claim) => (
            <li key={claim.id} className={claim.annulment ? "is-annulled" : undefined}>
              <p>{claim.sentence}</p>
              <p className="meta">
                {ACTIONS[claim.type].label} · {claim.status === "pending" ? "en votación" : claim.status === "approved" ? "cuenta" : "cerrado"}
                {claim.annulment ? " · Anulado" : ""}
                {claim.annulment?.reason ? ` · ${claim.annulment.reason}` : ""}
              </p>
              {claim.annulment ? null : (
                <div className="stack" style={{ marginTop: 10 }}>
                  <label className="field">
                    <span>Motivo (opcional)</span>
                    <input
                      value={reason[claim.id] ?? ""}
                      onChange={(event) => setReason((current) => ({ ...current, [claim.id]: event.target.value }))}
                      maxLength={200}
                    />
                  </label>
                  <div className="vote-actions">
                    <button
                      className="btn btn-line"
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void run(claim.id, { action: "annul", claimId: claim.id, reason: reason[claim.id] ?? "" })}
                    >
                      {busy === claim.id ? "Anulando…" : "Anular"}
                    </button>
                    {claim.type === "mvp" && claim.status === "pending" ? (
                      <button
                        className="btn btn-line"
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void run(`close-${claim.id}`, { action: "close", claimId: claim.id })}
                      >
                        Cerrar votación
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <h2>Gente</h2>
        <ul className="feed">
          {users.map((user) => (
            <li key={user.id}>
              <div className="feed-row">
                <Avatar user={user} size={44} tier={user.rank.tier} heart={Boolean(user.relationship)} alt="" />
                <div>
                  <p className="ellipsis">
                    <strong>{user.username}</strong>
                    {user.admin ? " · admin" : ""}
                    {user.id === me.id ? " · tú" : ""}
                  </p>
                  <p className="meta">{user.xp} XP</p>
                </div>
              </div>
              <div className="stack" style={{ marginTop: 10 }}>
                <label className="field">
                  <span>Nueva contraseña</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password[user.id] ?? ""}
                    onChange={(event) => setPassword((current) => ({ ...current, [user.id]: event.target.value }))}
                  />
                </label>
                <button
                  className="btn btn-line"
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void run(`pass-${user.id}`, { action: "password", userId: user.id, password: password[user.id] ?? "" })}
                >
                  Guardar contraseña
                </button>
                <button
                  className="btn btn-line"
                  type="button"
                  disabled={busy !== null || (user.admin && users.filter((item) => item.admin).length <= 1)}
                  onClick={() => void run(`role-${user.id}`, { action: "role", userId: user.id, admin: !user.admin })}
                >
                  {user.admin ? "Quitar admin" : "Hacer admin"}
                </button>
                {confirmId === user.id ? (
                  <button
                    className="btn btn-line"
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void run(`del-${user.id}`, { action: "delete", userId: user.id })}
                  >
                    Confirmar borrado
                  </button>
                ) : (
                  <button className="btn btn-ghost" type="button" disabled={user.id === me.id} onClick={() => setConfirmId(user.id)}>
                    Borrar cuenta
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {openProof ? (
        <div className="proof-sheet" role="dialog" aria-modal="true" aria-label="Prueba">
          <button className="btn btn-ghost" type="button" onClick={() => setOpenProof(null)}>
            Cerrar
          </button>
          <img src={openProof.url} alt="" />
          <p>{openProof.claim.sentence}</p>
          <p className="meta">
            {ACTIONS[openProof.claim.type].label} · x{openProof.claim.quantity}
            {openProof.claim.annulment ? " · Anulado" : ""}
            {openProof.claim.annulment?.reason ? ` · ${openProof.claim.annulment.reason}` : ""}
          </p>
          {openProof.claim.annulment ? null : (
            <div className="stack">
              <label className="field">
                <span>Motivo (opcional)</span>
                <input
                  value={reason[openProof.claim.id] ?? ""}
                  maxLength={200}
                  onChange={(event) => setReason((current) => ({ ...current, [openProof.claim.id]: event.target.value }))}
                />
              </label>
              <button
                className="btn btn-acid"
                type="button"
                disabled={busy !== null}
                onClick={() => void run(openProof.claim.id, { action: "annul", claimId: openProof.claim.id, reason: reason[openProof.claim.id] ?? "" }).then(() => setOpenProof(null))}
              >
                Anular canjeo
              </button>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}

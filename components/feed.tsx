"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { formatRemaining, formatWhen, formatXp } from "@/lib/format";
import type { FeedItem, VoteChoice } from "@/lib/types";
import { Avatar } from "./avatar";

export function Lightbox({ src, alt, onClose }: { src: string | null; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (src && !dialog.open) dialog.showModal();
  }, [src]);

  if (!src) return null;
  return (
    <dialog
      ref={ref}
      className="lightbox"
      aria-label={alt}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <button className="btn btn-line" type="button" onClick={onClose}>
        Cerrar
      </button>
      <img src={src} alt={alt} />
    </dialog>
  );
}

export function VotePanel({ item, onChange }: { item: FeedItem; onChange: (item: FeedItem) => void }) {
  const vote = item.vote;
  const [busy, setBusy] = useState<VoteChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!vote) return null;
  const width = vote.eligible > 0 ? Math.min(100, (vote.favor / vote.eligible) * 100) : 0;

  async function send(choice: VoteChoice) {
    setBusy(choice);
    setError(null);
    try {
      const result = await api<{ claim: FeedItem }>("/api/votes", {
        method: "POST",
        body: JSON.stringify({ claimId: item.id, choice }),
      });
      onChange(result.claim);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido votar");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="vote">
      <div className="track" aria-hidden="true">
        <div className="fill" style={{ width: `${width}%` }} />
      </div>
      <p className="meta">
        {item.status === "approved" ? "Concedido" : null}
        {item.status === "rejected" ? "No concedido" : null}
        {item.status === "pending" && vote.threshold == null ? "Hace falta más gente para votar" : null}
        {item.status === "pending" && vote.threshold != null
          ? `${vote.favor} a favor · ${vote.contra} en contra · hace falta ${vote.threshold}`
          : null}
        {" · "}
        {formatRemaining(vote.closesAt)}
      </p>
      {vote.myVote ? <p className="meta">Tu voto: {vote.myVote === "favor" ? "a favor" : "en contra"}</p> : null}
      {vote.canVote ? (
        <div className="vote-actions">
          <button
            className={vote.myVote === "favor" ? "btn btn-acid" : "btn btn-line"}
            type="button"
            disabled={busy !== null}
            onClick={() => void send("favor")}
          >
            {busy === "favor" ? "Enviando…" : "A favor"}
          </button>
          <button
            className={vote.myVote === "contra" ? "btn btn-line is-on" : "btn btn-line"}
            type="button"
            disabled={busy !== null}
            onClick={() => void send("contra")}
          >
            {busy === "contra" ? "Enviando…" : "En contra"}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FeedList({
  items,
  onOpen,
  onChange,
}: {
  items: FeedItem[];
  onOpen: (src: string, alt: string) => void;
  onChange?: (item: FeedItem) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="empty">
        <p className="kicker">Muro vacío</p>
        <p>Nadie ha canjeado todavía. La primera ronda es tuya.</p>
      </div>
    );
  }
  return (
    <ul className="feed">
      {items.map((item) => (
        <li key={item.id}>
          <div className="feed-row">
            <Avatar user={item} size={44} />
            <div>
              <p className="clamp">{item.sentence}</p>
              <p className="meta">
                {formatWhen(item.createdAt)}
                {item.status === "approved" && item.xpAwarded > 0 ? ` · +${formatXp(item.xpAwarded).replace(" XP", "")} XP` : ""}
              </p>
            </div>
          </div>
          {item.photoUrls.length > 0 ? (
            <div className="thumbs">
              {item.photoUrls.map((url, index) => (
                <button key={`${item.id}-${index}`} type="button" onClick={() => onOpen(url, item.sentence)} aria-label="Ver foto de prueba">
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          ) : null}
          {item.vote && onChange ? <VotePanel item={item} onChange={onChange} /> : null}
        </li>
      ))}
    </ul>
  );
}

export function Skeleton() {
  return (
    <div className="stack" aria-busy="true" aria-label="Cargando">
      <div className="skeleton sk-line" />
      <div className="skeleton sk-hero" />
      <div className="skeleton sk-block" />
      <div className="skeleton sk-block" />
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="empty">
      <p role="alert">{message}</p>
      <button className="btn btn-line" type="button" onClick={onRetry}>
        Reintentar
      </button>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { formatMadridTime, nightChoices, nightLabel } from "@/lib/nights";
import type { HighlightView } from "@/lib/types";
import { Avatar } from "../avatar";
import { LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

export function HighlightNightScreen({ night }: { night: string }) {
  const query = useGet<{ items: HighlightView[] }>(`/api/highlights?night=${encodeURIComponent(night)}`);
  const [index, setIndex] = useState(0);
  const [touchX, setTouchX] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) {
    return (
      <div className="empty">
        <p>Esa noche no vale.</p>
        <Link className="link" href="/highlights">
          Volver
        </Link>
      </div>
    );
  }
  if (query.loading) return <Skeleton />;
  if (!query.data) return <LoadError message={query.error ?? "No se ha podido abrir la noche"} onRetry={query.reload} />;
  const items = query.data.items;
  const item = items[Math.min(index, Math.max(items.length - 1, 0))];

  async function remove(id: string) {
    setError(null);
    try {
      await api("/api/highlights", { method: "POST", body: JSON.stringify({ action: "delete", id }) });
      setIndex(0);
      query.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido borrar");
    }
  }

  async function move(id: string, nightKey: string) {
    setError(null);
    try {
      await api("/api/highlights", { method: "POST", body: JSON.stringify({ action: "move", id, nightKey }) });
      query.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido mover");
    }
  }

  return (
    <div className="story">
      <header className="story-top">
        <Link className="btn btn-ghost" href="/highlights">
          Cerrar
        </Link>
        <p>{nightLabel(night)}</p>
        <p className="meta">
          {items.length === 0 ? "Vacío" : `${Math.min(index + 1, items.length)} / ${items.length}`}
        </p>
      </header>
      {item ? (
        <div
          className="story-stage"
          onTouchStart={(event) => setTouchX(event.changedTouches[0]?.clientX ?? null)}
          onTouchEnd={(event) => {
            const end = event.changedTouches[0]?.clientX;
            if (touchX == null || end == null) return;
            if (end - touchX > 40) setIndex((current) => Math.max(0, current - 1));
            if (touchX - end > 40) setIndex((current) => Math.min(items.length - 1, current + 1));
          }}
        >
          {item.kind === "video" ? (
            <video key={item.id} className="story-media" src={item.url} poster={item.posterUrl ?? undefined} controls autoPlay playsInline />
          ) : (
            <img key={item.id} className="story-media" src={item.url} alt="" />
          )}
          <button className="story-nav left" type="button" aria-label="Anterior" onClick={() => setIndex((current) => Math.max(0, current - 1))} />
          <button className="story-nav right" type="button" aria-label="Siguiente" onClick={() => setIndex((current) => Math.min(items.length - 1, current + 1))} />
        </div>
      ) : (
        <div className="empty">
          <p>Esta noche todavía no tiene highlights.</p>
        </div>
      )}
      {item ? (
        <footer className="story-foot">
          <div className="feed-row">
            <Avatar user={item} size={40} alt="" />
            <div>
              <p className="ellipsis">{item.username}</p>
              <p className="meta">{formatMadridTime(item.capturedAt)}</p>
            </div>
          </div>
          {item.canDelete ? (
            <label className="field">
              <span>Mover de noche</span>
              <select value={item.nightKey} onChange={(event) => void move(item.id, event.target.value)}>
                {nightChoices(item.nightKey).map((choice) => (
                  <option key={choice.key} value={choice.key}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {item.canDelete ? (
            <button className="btn btn-line" type="button" onClick={() => void remove(item.id)}>
              Borrar
            </button>
          ) : null}
          {error ? (
            <p className="alert" role="alert">
              {error}
            </p>
          ) : null}
        </footer>
      ) : null}
    </div>
  );
}

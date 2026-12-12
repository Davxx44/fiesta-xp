"use client";

import Link from "next/link";
import { useState } from "react";
import { upload } from "@vercel/blob/client";
import { api } from "@/lib/client";
import { choicesFor, momentOf, prepareImage, prepareVideo } from "@/lib/capture";
import { nightKeyFromMs, nightLabel } from "@/lib/nights";
import type { NightSummary, PublicUser } from "@/lib/types";
import { LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

type ListResponse = { clientUpload: boolean; nights: NightSummary[] };
type Pending = { file: File; capturedAt: number; nightKey: string; error?: string };

export function HighlightsScreen() {
  const query = useGet<ListResponse>("/api/highlights");
  const me = useGet<{ me: PublicUser }>("/api/me");
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState("");

  async function onPick(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const next: Pending[] = [];
    for (const file of list) {
      try {
        const capturedAt = await momentOf(file);
        if (file.type.startsWith("video/")) await prepareVideo(file);
        next.push({ file, capturedAt, nightKey: nightKeyFromMs(capturedAt) });
      } catch (err) {
        next.push({
          file,
          capturedAt: Date.now(),
          nightKey: nightKeyFromMs(Date.now()),
          error: err instanceof Error ? err.message : "No hemos podido leer ese archivo",
        });
      }
    }
    setPending(next);
  }

  async function uploadOne(item: Pending) {
    const video = item.file.type.startsWith("video/");
    if (video) {
      const prepared = await prepareVideo(item.file);
      if (query.data?.clientUpload && me.data?.me.id) {
        const ext = item.file.type === "video/webm" ? "webm" : item.file.type === "video/quicktime" ? "mov" : "mp4";
        const pathname = `highlights-media/${me.data.me.id}/${crypto.randomUUID()}.${ext}`;
        const blob = await upload(pathname, item.file, {
          access: "public",
          handleUploadUrl: "/api/highlights/upload",
          contentType: item.file.type || "video/mp4",
          multipart: item.file.size > 4 * 1024 * 1024,
        });
        let posterUrl: string | null = null;
        let posterPath: string | null = null;
        if (prepared.poster) {
          const form = new FormData();
          form.set("action", "poster");
          form.set("file", prepared.poster);
          const saved = await api<{ url: string; pathname: string }>("/api/highlights", { method: "POST", body: form });
          posterUrl = saved.url;
          posterPath = saved.pathname;
        }
        await api("/api/highlights", {
          method: "POST",
          body: JSON.stringify({
            kind: "video",
            url: blob.url,
            pathname: blob.pathname,
            posterUrl,
            posterPath,
            capturedAt: new Date(item.capturedAt).toISOString(),
            nightKey: item.nightKey,
          }),
        });
        return;
      }
      const form = new FormData();
      form.set("file", item.file);
      form.set("capturedAt", String(item.capturedAt));
      form.set("nightKey", item.nightKey);
      if (prepared.poster) form.set("poster", prepared.poster);
      await api("/api/highlights", { method: "POST", body: form });
      return;
    }
    const image = await prepareImage(item.file);
    const form = new FormData();
    form.set("file", image.image);
    form.set("capturedAt", String(item.capturedAt));
    form.set("nightKey", item.nightKey);
    await api("/api/highlights", { method: "POST", body: form });
  }

  async function submit() {
    const ready = pending.filter((item) => !item.error);
    if (!ready.length) return;
    setBusy(true);
    setError(null);
    try {
      for (let index = 0; index < ready.length; index += 1) {
        setProgress(`${index + 1} de ${ready.length}`);
        await uploadOne(ready[index]);
      }
      setPending([]);
      setProgress("");
      query.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido subir");
    } finally {
      setBusy(false);
    }
  }

  if (query.loading) return <Skeleton />;
  if (!query.data) return <LoadError message={query.error ?? "No se han podido cargar las noches"} onRetry={query.reload} />;

  return (
    <>
      <p className="kicker">De la salida</p>
      <h1>Highlights</h1>
      <p className="lede">Fotos y vídeos de la noche, del sábado a las diez hasta el domingo por la mañana.</p>
      <label className="photo-pick">
        Sube fotos o vídeos
        <input
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime"
          multiple
          hidden
          onChange={(event) => {
            void onPick(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      {pending.length > 0 ? (
        <ul className="feed">
          {pending.map((item, index) => (
            <li key={`${item.file.name}-${index}`}>
              <p className="ellipsis">{item.file.name}</p>
              {item.error ? (
                <p className="alert">{item.error}</p>
              ) : (
                <label className="field">
                  <span>Noche</span>
                  <select
                    value={item.nightKey}
                    onChange={(event) =>
                      setPending((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, nightKey: event.target.value } : entry)))
                    }
                  >
                    {choicesFor(item.capturedAt).map((choice) => (
                      <option key={choice.key} value={choice.key}>
                        {choice.label}
                      </option>
                    ))}
                    {choicesFor(item.capturedAt).some((choice) => choice.key === item.nightKey) ? null : (
                      <option value={item.nightKey}>{nightLabel(item.nightKey)}</option>
                    )}
                  </select>
                </label>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {pending.some((item) => !item.error) ? (
        <button className="btn btn-acid" type="button" disabled={busy} onClick={() => void submit()}>
          {busy ? `Subiendo ${progress}` : "Subir a la noche"}
        </button>
      ) : null}
      <p className="fine">Vídeos de hasta 60 s y 50 MB. Las fotos se comprimen antes de subir.</p>

      <section className="section">
        <h2>Salidas</h2>
        {query.data.nights.length === 0 ? (
          <div className="empty">
            <p>Todavía no hay highlights. Sube la primera foto de la noche.</p>
          </div>
        ) : (
          <div className="night-list">
            {query.data.nights.map((night) => (
              <Link key={night.nightKey} href={`/highlights/${night.nightKey}`} className="night-card">
                <span className="covers">
                  {night.covers.length === 0 ? <span className="cover-empty" /> : null}
                  {night.covers.map((url) => (
                    <img key={url} src={url} alt="" />
                  ))}
                </span>
                <span className="night-copy">
                  <strong>{night.label}</strong>
                  <span className="meta">{night.count} {night.count === 1 ? "toma" : "tomas"}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

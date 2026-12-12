"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, compressImage, storeRank, celebrateRank } from "@/lib/client";
import { ACTIONS, MAX_MVP_PHOTOS, MAX_QUANTITY } from "@/lib/game";
import type { ActionType, FeedItem, PublicUser } from "@/lib/types";
import { FeedList, Lightbox, LoadError, Skeleton } from "../feed";
import { IconBeer, IconCrown, IconCup, IconPair, IconShot } from "../icons";
import { useGet } from "../use-get";

const ORDER: ActionType[] = ["cerveza", "chupito", "cubata", "lio", "mvp"];
const ICONS = {
  cerveza: IconBeer,
  chupito: IconShot,
  cubata: IconCup,
  lio: IconPair,
  mvp: IconCrown,
};

type MeResponse = { me: PublicUser };

export function CanjearScreen() {
  const params = useSearchParams();
  const initial = params.get("tab") === "muro" ? "muro" : "canjear";
  const [tab, setTab] = useState<"canjear" | "muro">(initial);
  const meQuery = useGet<MeResponse>("/api/me");
  const feedQuery = useGet<{ feed: FeedItem[] }>("/api/feed");
  const [open, setOpen] = useState<ActionType | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (params.get("tab") === "muro") setTab("muro");
  }, [params]);

  const me = meQuery.data?.me ?? null;
  const pendingMvp = useMemo(
    () => feedQuery.data?.feed.some((item) => item.type === "mvp" && item.status === "pending" && item.userId === me?.id) ?? false,
    [feedQuery.data, me?.id],
  );

  function resetComposer() {
    setQuantity(1);
    setFiles([]);
    setPreviews((current) => {
      current.forEach((url) => URL.revokeObjectURL(url));
      return [];
    });
    setError(null);
  }

  async function onPick(list: FileList | null, type: ActionType) {
    if (!list?.length) return;
    setError(null);
    const incoming = [...list];
    const limit = type === "mvp" ? MAX_MVP_PHOTOS : 1;
    const next = type === "mvp" ? [...files, ...incoming].slice(0, limit) : incoming.slice(0, 1);
    try {
      const compressed: File[] = [];
      for (const file of next) compressed.push(await compressImage(file));
      setFiles(compressed);
      setPreviews((current) => {
        current.forEach((url) => URL.revokeObjectURL(url));
        return compressed.map((file) => URL.createObjectURL(file));
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No hemos podido leer esa foto");
    }
  }

  async function submit(type: ActionType) {
    if (files.length === 0) {
      setError("Hace falta una foto de prueba.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const body = new FormData();
      body.set("type", type);
      body.set("quantity", String(type === "mvp" ? 1 : quantity));
      files.forEach((file) => body.append("photo", file));
      const result = await api<{ claim: FeedItem; me: PublicUser; rankUp: { name: string } | null }>("/api/claims", {
        method: "POST",
        body,
      });
      storeRank(result.me.id, result.me.level);
      if (result.rankUp) celebrateRank(result.rankUp.name);
      setNotice(result.claim.sentence);
      resetComposer();
      setOpen(null);
      setTab("muro");
      feedQuery.setData((current) => ({
        feed: [result.claim, ...(current?.feed ?? []).filter((item) => item.id !== result.claim.id)],
      }));
      meQuery.reload();
      feedQuery.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se ha podido canjear");
    } finally {
      setBusy(false);
    }
  }

  if (meQuery.loading || feedQuery.loading) return <Skeleton />;
  if (!me) return <LoadError message={meQuery.error ?? "No se ha podido cargar"} onRetry={meQuery.reload} />;

  return (
    <>
      <p className="kicker">La noche</p>
      <h1>Canjear</h1>
      <div className="seg" role="tablist" aria-label="Canjear o muro" style={{ marginTop: 16 }}>
        <button className={tab === "canjear" ? "btn btn-acid" : "btn btn-line"} type="button" role="tab" aria-selected={tab === "canjear"} onClick={() => setTab("canjear")}>
          Canjear
        </button>
        <button className={tab === "muro" ? "btn btn-acid" : "btn btn-line"} type="button" role="tab" aria-selected={tab === "muro"} onClick={() => setTab("muro")}>
          Muro
        </button>
      </div>
      {notice ? <p className="ok">{notice}</p> : null}

      {tab === "canjear" ? (
        <ul className="actions">
          {ORDER.map((type) => {
            const action = ACTIONS[type];
            const Icon = ICONS[type];
            const blocked = (type === "lio" && Boolean(me.relationship)) || (type === "mvp" && pendingMvp);
            const reason =
              type === "lio" && me.relationship
                ? "En relación no se canjean líos."
                : type === "mvp" && pendingMvp
                  ? "Ya tienes un MVP en votación."
                  : action.hint;
            const expanded = open === type && !blocked;
            return (
              <li key={type}>
                <button
                  className="action"
                  type="button"
                  aria-expanded={expanded}
                  disabled={blocked}
                  onClick={() => {
                    setOpen(expanded ? null : type);
                    resetComposer();
                  }}
                >
                  <span className="glyph">
                    <Icon />
                  </span>
                  <span>
                    <b>{action.label}</b>
                    <small>{reason}</small>
                  </span>
                  <span className="xp-chip">+{action.xp}</span>
                </button>
                {expanded ? (
                  <div className="panel">
                    {type !== "mvp" ? (
                      <div className="stepper">
                        <button type="button" aria-label="Menos" onClick={() => setQuantity((value) => Math.max(1, value - 1))} disabled={quantity <= 1}>
                          −
                        </button>
                        <strong aria-live="polite">{quantity}</strong>
                        <button type="button" aria-label="Más" onClick={() => setQuantity((value) => Math.min(MAX_QUANTITY, value + 1))} disabled={quantity >= MAX_QUANTITY}>
                          +
                        </button>
                      </div>
                    ) : (
                      <p className="meta">Una propuesta. El grupo vota durante 48 h.</p>
                    )}
                    <label className="photo-pick">
                      {type === "mvp" ? `Fotos de prueba (hasta ${MAX_MVP_PHOTOS})` : "Sube la foto de prueba"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple={type === "mvp"}
                        hidden
                        onChange={(event) => {
                          void onPick(event.target.files, type);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {previews.length > 0 ? (
                      <div className="previews">
                        {previews.map((src, index) => (
                          <figure key={src}>
                            <img src={src} alt="" />
                            <button
                              type="button"
                              aria-label="Quitar foto"
                              onClick={() => {
                                setFiles((current) => current.filter((_, i) => i !== index));
                                setPreviews((current) => current.filter((_, i) => i !== index));
                              }}
                            >
                              ×
                            </button>
                          </figure>
                        ))}
                      </div>
                    ) : null}
                    {error && open === type ? (
                      <p className="alert" role="alert">
                        {error}
                      </p>
                    ) : null}
                    <button className="btn btn-acid" type="button" disabled={busy} onClick={() => void submit(type)}>
                      {busy ? "Canjeando…" : `Canjear · +${action.xp * (type === "mvp" ? 1 : quantity)} XP`}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : feedQuery.data ? (
        <FeedList
          items={feedQuery.data.feed}
          onOpen={(src, alt) => setPhoto({ src, alt })}
          onChange={(next) => {
            feedQuery.setData((current) =>
              current ? { feed: current.feed.map((item) => (item.id === next.id ? next : item)) } : current,
            );
            if (next.status !== "pending") meQuery.reload();
          }}
        />
      ) : (
        <LoadError message={feedQuery.error ?? "No se ha podido cargar el muro"} onRetry={feedQuery.reload} />
      )}
      <p className="fine">La foto es la prueba. Bebe con responsabilidad.</p>
      <Lightbox src={photo?.src ?? null} alt={photo?.alt ?? ""} onClose={() => setPhoto(null)} />
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { rememberRank } from "@/lib/client";
import { formatXp, greeting } from "@/lib/format";
import type { FeedItem, PublicUser } from "@/lib/types";
import { Avatar } from "../avatar";
import { FeedList, Lightbox, LoadError, Skeleton, VotePanel } from "../feed";
import { IconCamera, IconList, IconMedal, IconPlus, IconRank } from "../icons";
import { useGet } from "../use-get";

type HomeData = { me: PublicUser; feed: FeedItem[]; openVotes: FeedItem[] };

export function HomeScreen() {
  const { data, setData, error, loading, reload } = useGet<HomeData>("/api/home");
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);
  const hello = greeting();

  useEffect(() => {
    if (data?.me) rememberRank(data.me.id, data.me.level, data.me.rank.name);
  }, [data?.me]);

  if (loading) return <Skeleton />;
  if (!data) return <LoadError message={error ?? "No se ha podido cargar"} onRetry={reload} />;

  const { me } = data;
  function replaceVote(next: FeedItem) {
    setData((current) => {
      if (!current) return current;
      const feed = current.feed.some((item) => item.id === next.id)
        ? current.feed.map((item) => (item.id === next.id ? next : item))
        : [next, ...current.feed].slice(0, 5);
      return {
        ...current,
        openVotes: current.openVotes.map((item) => (item.id === next.id ? next : item)),
        feed,
      };
    });
  }

  return (
    <>
      <header className="hello">
        <Avatar user={me} size={64} tier={me.rank.tier} heart={Boolean(me.relationship)} alt="" />
        <div>
          <p className="kicker">{hello}</p>
          <h1 title={me.username}>{me.username}</h1>
        </div>
      </header>
      <section className="score" aria-label="Tu rango">
        <p className={`rank-name tier-${me.rank.tier}`}>{me.rank.name}</p>
        <p className="xp">
          {new Intl.NumberFormat("es-ES").format(me.xp)}
          <span>XP</span>
        </p>
        <div className="track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(me.progress * 100)} aria-label="Progreso al siguiente rango">
          <div className="fill" style={{ width: `${me.progress * 100}%` }} />
        </div>
        <p className="meta" style={{ marginTop: 8 }}>
          Nivel {me.level}
          {me.nextRank && me.xpToNext != null ? ` · ${formatXp(me.xpToNext)} para ${me.nextRank.name}` : " · rango máximo"}
        </p>
        {me.relationship ? (
          <p className="meta">
            En relación con {me.relationship.partnerName}
            {me.relationship.weeks > 0 ? ` · bonus ${formatXp(me.relationship.bonusXp)}` : " · el bonus llega al cumplir una semana"}
          </p>
        ) : null}
      </section>

      <nav className="jumps" aria-label="Accesos">
        <Link href="/highlights">
          <IconCamera size={20} />
          Noches
        </Link>
        <Link href="/canjear">
          <IconPlus size={20} />
          Canjear
        </Link>
        <Link href="/ranking">
          <IconRank size={20} />
          Ranking
        </Link>
        <Link href="/rango">
          <IconMedal size={20} />
          Rangos
        </Link>
        <Link href="/canjear?tab=muro">
          <IconList size={20} />
          Muro
        </Link>
      </nav>

      {data.openVotes.length > 0 ? (
        <section className="callout">
          <h2>{data.openVotes.some((item) => item.status === "pending" && !item.vote?.myVote) ? "Te toca votar" : "Votación"}</h2>
          <ul className="feed">
            {data.openVotes.map((item) => (
              <li key={item.id}>
                <div className="feed-row">
                  <Avatar user={item} size={40} />
                  <div>
                    <p className="clamp">{item.sentence}</p>
                    <p className="meta">{item.username}</p>
                  </div>
                </div>
                {item.photoUrls[0] ? (
                  <div className="thumbs">
                    <button type="button" onClick={() => setPhoto({ src: item.photoUrls[0], alt: item.sentence })} aria-label="Ver foto de la propuesta">
                      <img src={item.photoUrls[0]} alt="" />
                    </button>
                  </div>
                ) : null}
                <VotePanel item={item} onChange={replaceVote} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section">
        <div className="row-head">
          <h2>Últimos canjeos</h2>
          <Link className="link" href="/canjear?tab=muro">
            Ver muro
          </Link>
        </div>
        {error ? <p className="alert">{error}</p> : null}
        <FeedList items={data.feed} onOpen={(src, alt) => setPhoto({ src, alt })} />
      </section>
      <p className="fine">Bebe con responsabilidad.</p>
      <Lightbox src={photo?.src ?? null} alt={photo?.alt ?? ""} onClose={() => setPhoto(null)} />
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { formatXp } from "@/lib/format";
import type { FeedItem, PublicUser } from "@/lib/types";
import { Avatar } from "../avatar";
import { FeedList, Lightbox, LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

const STATS: { key: keyof PublicUser["stats"]; label: string }[] = [
  { key: "cerveza", label: "Cervezas" },
  { key: "chupito", label: "Chupitos" },
  { key: "cubata", label: "Cubatas" },
  { key: "lio", label: "Líos" },
  { key: "mvp", label: "MVPs" },
];

export function PersonScreen({ id }: { id: string }) {
  const { data, error, loading, reload } = useGet<{ user: PublicUser; feed: FeedItem[] }>(`/api/users/${id}`);
  const [photo, setPhoto] = useState<{ src: string; alt: string } | null>(null);
  if (loading) return <Skeleton />;
  if (!data) return <LoadError message={error ?? "Esa persona no está"} onRetry={reload} />;
  const { user } = data;

  return (
    <>
      <Link className="back" href="/ranking">
        ← Ranking
      </Link>
      <div className="profile-head">
        <Avatar user={user} size={104} heart={Boolean(user.relationship)} tier={user.rank.tier} alt={`Foto de ${user.username}`} />
        <h1 title={user.username}>{user.username}</h1>
        <p className={`tier-${user.rank.tier}`}>
          Nv. {user.level} · {user.rank.name}
        </p>
        <p className="xp" style={{ fontSize: 48 }}>
          {new Intl.NumberFormat("es-ES").format(user.xp)}
          <span>XP</span>
        </p>
        {user.relationship ? <p className="meta">En relación con {user.relationship.partnerName}</p> : null}
      </div>
      <dl className="stats">
        {STATS.map((stat) => (
          <div key={stat.key}>
            <dt>{stat.label}</dt>
            <dd>{user.stats[stat.key]}</dd>
          </div>
        ))}
      </dl>
      <section className="section">
        <h2>Canjeos</h2>
        <FeedList items={data.feed} onOpen={(src, alt) => setPhoto({ src, alt })} />
      </section>
      <Lightbox src={photo?.src ?? null} alt={photo?.alt ?? ""} onClose={() => setPhoto(null)} />
    </>
  );
}

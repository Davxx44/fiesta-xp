"use client";

import { useEffect } from "react";
import { rememberRank } from "@/lib/client";
import { formatXp } from "@/lib/format";
import { RANKS } from "@/lib/game";
import type { PublicUser } from "@/lib/types";
import { LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

export function RangoScreen() {
  const { data, error, loading, reload } = useGet<{ me: PublicUser }>("/api/home");
  useEffect(() => {
    if (data?.me) rememberRank(data.me.id, data.me.level, data.me.rank.name);
  }, [data?.me]);
  if (loading) return <Skeleton />;
  if (!data) return <LoadError message={error ?? "No se ha podido cargar"} onRetry={reload} />;
  const { me } = data;

  return (
    <>
      <p className="kicker">Nivel {me.level}</p>
      <h1 className={`tier-${me.rank.tier}`}>{me.rank.name}</h1>
      <p className="lede" style={{ marginTop: 8 }}>
        {me.rank.blurb}
      </p>
      <p className="xp">
        {new Intl.NumberFormat("es-ES").format(me.xp)}
        <span>XP</span>
      </p>
      <div className="track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(me.progress * 100)} aria-label="Progreso al siguiente rango">
        <div className="fill" style={{ width: `${me.progress * 100}%` }} />
      </div>
      <p className="meta" style={{ marginTop: 8 }}>
        {me.nextRank && me.xpToNext != null ? `${formatXp(me.xpToNext)} para ${me.nextRank.name}` : "Rango máximo. La noche es tuya."}
      </p>
      <ol className="ladder">
        {RANKS.map((rank, index) => {
          const state = me.xp >= rank.minXp ? (rank.id === me.rank.id ? "now" : "done") : "locked";
          return (
            <li key={rank.id} className={state}>
              <span className="lvl">{index + 1}</span>
              <span>
                <strong className={state === "now" ? `tier-${rank.tier}` : undefined}>{rank.name}</strong>
                <span className="blurb">
                  {formatXp(rank.minXp)}
                  {state === "now" ? " · estás aquí" : state === "done" ? " · conseguido" : ""}
                  {" · "}
                  {rank.blurb}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

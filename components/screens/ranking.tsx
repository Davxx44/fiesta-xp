"use client";

import Link from "next/link";
import { formatXp } from "@/lib/format";
import type { PublicUser } from "@/lib/types";
import { Avatar } from "../avatar";
import { LoadError, Skeleton } from "../feed";
import { useGet } from "../use-get";

type Row = PublicUser & { place: number };

export function RankingScreen() {
  const { data, error, loading, reload } = useGet<{ users: Row[] }>("/api/ranking");
  if (loading) return <Skeleton />;
  if (!data) return <LoadError message={error ?? "No se ha podido cargar el ranking"} onRetry={reload} />;

  const [first, second, third] = [data.users[0], data.users[1], data.users[2]];
  const podium = [second, first, third].filter((user): user is Row => Boolean(user));

  return (
    <>
      <p className="kicker">El grupo</p>
      <h1>Ranking</h1>
      <div className={`podium count-${podium.length}`}>
        {podium.map((user) => (
          <Link key={user.id} href={`/ranking/${user.id}`} className={user.place === 1 ? "first" : undefined}>
            <span className="place">{user.place}</span>
            <Avatar user={user} size={user.place === 1 ? 84 : 64} heart={Boolean(user.relationship)} tier={user.rank.tier} alt="" />
            <span className="name">{user.username}</span>
            <span className="pts">{formatXp(user.xp)}</span>
          </Link>
        ))}
      </div>
      <ol className="board">
        {data.users.map((user) => (
          <li key={user.id}>
            <Link href={`/ranking/${user.id}`}>
              <span className="pos">{user.place}</span>
              <Avatar user={user} size={44} heart={Boolean(user.relationship)} tier={user.rank.tier} alt="" />
              <span className="who">
                <strong>{user.username}</strong>
                <span className={`meta tier-${user.rank.tier}`}>
                  Nv. {user.level} · {user.rank.name}
                </span>
              </span>
              <span className="xp-col">{formatXp(user.xp)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

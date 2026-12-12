import type { RankTier } from "@/lib/types";
import { IconHeart } from "./icons";

const COLORS = ["#e2ff4d", "#ff3d86", "#ffd27a", "#e4d7d2"];

function colorFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const letters = parts.map((part) => [...part][0] ?? "").join("");
  return letters.toLocaleUpperCase("es-ES") || "·";
}

export function Avatar({
  user,
  size = 40,
  heart = false,
  tier = "stone",
  alt,
}: {
  user: { id?: string; username: string; avatarUrl: string | null };
  size?: number;
  heart?: boolean;
  tier?: RankTier;
  alt?: string;
}) {
  const label = alt ?? "";
  return (
    <span className={`avatar tier-${tier}`} style={{ ["--size" as string]: `${size}px`, ["--face" as string]: colorFor(user.id ?? user.username) }}>
      <span className="avatar-face">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt={label} />
        ) : (
          <span className="avatar-initials" aria-hidden={label === "" ? true : undefined}>
            {initials(user.username)}
          </span>
        )}
      </span>
      <span className="avatar-ring" aria-hidden="true" />
      {heart ? (
        <span className="heart">
          <IconHeart size={Math.max(10, Math.round(size * 0.22))} />
        </span>
      ) : null}
    </span>
  );
}

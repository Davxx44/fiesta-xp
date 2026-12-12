import { IconHeart } from "./icons";

const COLORS = ["#e2ff4d", "#ff3d86", "#ffd27a", "#e4d7d2"];

function colorFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const letters = parts.map((part) => part[0] ?? "").join("");
  return letters.toUpperCase() || "·";
}

export function Avatar({
  user,
  size = 40,
  heart = false,
  alt,
}: {
  user: { id?: string; username: string; avatarUrl: string | null };
  size?: number;
  heart?: boolean;
  alt?: string;
}) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: colorFor(user.id ?? user.username), fontSize: size * 0.34 }}>
      {user.avatarUrl ? <img src={user.avatarUrl} alt={alt ?? ""} /> : <span>{initials(user.username)}</span>}
      {heart ? (
        <span className="heart">
          <IconHeart size={12} />
        </span>
      ) : null}
    </span>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicUser } from "@/lib/types";
import { useGet } from "./use-get";
import { IconCamera, IconHome, IconMedal, IconPlus, IconRank, IconShield, IconUser } from "./icons";

const tabs = [
  { href: "/", label: "Inicio", icon: IconHome, match: (path: string) => path === "/" },
  { href: "/ranking", label: "Ranking", icon: IconRank, match: (path: string) => path.startsWith("/ranking") },
  { href: "/highlights", label: "Noches", icon: IconCamera, match: (path: string) => path.startsWith("/highlights") },
  { href: "/rango", label: "Rango", icon: IconMedal, match: (path: string) => path.startsWith("/rango") },
  { href: "/canjear", label: "Canjear", icon: IconPlus, match: (path: string) => path.startsWith("/canjear") },
  { href: "/perfil", label: "Perfil", icon: IconUser, match: (path: string) => path.startsWith("/perfil") },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [rankName, setRankName] = useState<string | null>(null);
  const me = useGet<{ me: PublicUser }>("/api/me");
  const items = me.data?.me.admin
    ? [...tabs, { href: "/admin", label: "Admin", icon: IconShield, match: (path: string) => path.startsWith("/admin") }]
    : tabs;

  useEffect(() => {
    const onRank = (event: Event) => {
      setRankName((event as CustomEvent<string>).detail);
      void import("canvas-confetti")
        .then(({ default: confetti }) => {
          void confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.68 },
            colors: ["#e2ff4d", "#ff3d86", "#ffd27a", "#fff6f1"],
            disableForReducedMotion: true,
          });
        })
        .catch(() => undefined);
    };
    window.addEventListener("fiesta-rank", onRank);
    return () => window.removeEventListener("fiesta-rank", onRank);
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <div className="app">
      <div className="page" key={pathname}>
        {children}
      </div>
      <nav className="tabbar" aria-label="Secciones">
        {items.map((tab) => {
          const Icon = tab.icon;
          const current = tab.match(pathname);
          return (
            <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>
              <Icon />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
      {rankName ? (
        <div className="rankup" role="dialog" aria-modal="true" aria-labelledby="rankup-title">
          <p className="kicker">Subes de rango</p>
          <h2 id="rankup-title">{rankName}</h2>
          <button className="btn btn-acid" type="button" onClick={() => setRankName(null)}>
            Seguimos
          </button>
        </div>
      ) : null}
    </div>
  );
}

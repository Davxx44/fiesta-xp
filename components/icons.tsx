type Props = { size?: number };

function svg(size = 24) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
}

export function IconShield({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M12 3 5 6v6c0 4 3 6.5 7 8 4-1.5 7-4 7-8V6z" />
    </svg>
  );
}

export function IconHome({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
    </svg>
  );
}

export function IconRank({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M7 20V10M12 20V4M17 20v-6" />
    </svg>
  );
}

export function IconMedal({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <circle cx="12" cy="14" r="5" />
      <path d="M9 5h6l-1.2 5.2M9 5 7 9.5M15 5l2 4.5" />
    </svg>
  );
}

export function IconPlus({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

export function IconList({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M9 7h10M9 12h10M9 17h7" />
      <circle cx="5.2" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="5.2" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="5.2" cy="17" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconUser({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19.2c1.2-2.8 3.4-4.2 6.5-4.2s5.3 1.4 6.5 4.2" />
    </svg>
  );
}

export function IconHeart({ size }: Props) {
  return (
    <svg {...svg(size)} fill="currentColor" stroke="none">
      <path d="M12 19s-6.2-3.8-6.2-8.1A3.4 3.4 0 0 1 12 8.2a3.4 3.4 0 0 1 6.2 2.7C18.2 15.2 12 19 12 19z" />
    </svg>
  );
}

export function IconBeer({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M8 8h7v9a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3z" />
      <path d="M15 10h2.2a2 2 0 0 1 0 4H15M8 8c.4-2 1.2-3 2.2-3h3.6" />
    </svg>
  );
}

export function IconShot({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M9 8h6l-.6 6.2a2.2 2.2 0 0 1-2.2 2H11.8a2.2 2.2 0 0 1-2.2-2zM8 19h8" />
    </svg>
  );
}

export function IconCup({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M8 6h8l-.7 9.2A3 3 0 0 1 12.3 18h-.6a3 3 0 0 1-3-2.8z" />
      <path d="M16 8h2.2a2.2 2.2 0 0 1 0 4.4H16M10 4.5 9.2 6M13 4.5 12.2 6" />
    </svg>
  );
}

export function IconPair({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <circle cx="9" cy="9" r="2.4" />
      <circle cx="16" cy="10" r="2" />
      <path d="M4.8 18c.7-2.2 2.2-3.3 4.2-3.3 2 0 3.5 1.1 4.2 3.3M13.2 18c.4-1.5 1.4-2.4 2.8-2.6 1.6-.2 2.8.6 3.4 2.4" />
    </svg>
  );
}

export function IconCrown({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M4 16.5 6.2 8l3.3 3.2L12 6l2.5 5.2L17.8 8 20 16.5zM6 19h12" />
    </svg>
  );
}

export function IconCamera({ size }: Props) {
  return (
    <svg {...svg(size)}>
      <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

// Preset avatar characters for the customer portal profile.
// Drawn in code (no image files). Ids a1..a16 must match the API list.

type Hair = "short" | "side" | "long" | "bun" | "curly" | "hijab" | "cap" | "bald" | "spiky" | "bob";

interface AvatarDef {
  id: string;
  bg: [string, string];
  skin: string;
  hair: Hair;
  hairColor: string;
  shirt: string;
  glasses?: boolean;
  beard?: boolean;
  blush?: boolean;
}

const SKIN = { light: "#F6D2B8", wheat: "#E8B48F", tan: "#C98E66", brown: "#9C6644", deep: "#734A31" };

export const AVATARS: AvatarDef[] = [
  { id: "a1", bg: ["#FDBA74", "#F97316"], skin: SKIN.wheat, hair: "short", hairColor: "#1F1A17", shirt: "#1E293B" },
  { id: "a2", bg: ["#F9A8D4", "#EC4899"], skin: SKIN.light, hair: "long", hairColor: "#3B2417", shirt: "#FFFFFF", blush: true },
  { id: "a3", bg: ["#93C5FD", "#3B82F6"], skin: SKIN.tan, hair: "side", hairColor: "#111827", shirt: "#F59E0B", glasses: true },
  { id: "a4", bg: ["#86EFAC", "#10B981"], skin: SKIN.brown, hair: "hijab", hairColor: "#0F766E", shirt: "#0F766E", blush: true },
  { id: "a5", bg: ["#C4B5FD", "#8B5CF6"], skin: SKIN.wheat, hair: "cap", hairColor: "#EF4444", shirt: "#111827" },
  { id: "a6", bg: ["#FDE68A", "#F59E0B"], skin: SKIN.deep, hair: "curly", hairColor: "#1C1917", shirt: "#7C3AED" },
  { id: "a7", bg: ["#A5F3FC", "#06B6D4"], skin: SKIN.light, hair: "bun", hairColor: "#78350F", shirt: "#DB2777", glasses: true },
  { id: "a8", bg: ["#FCA5A5", "#EF4444"], skin: SKIN.tan, hair: "short", hairColor: "#1F1A17", shirt: "#FFFFFF", beard: true },
  { id: "a9", bg: ["#D9F99D", "#84CC16"], skin: SKIN.wheat, hair: "spiky", hairColor: "#422006", shirt: "#2563EB" },
  { id: "a10", bg: ["#FBCFE8", "#F472B6"], skin: SKIN.brown, hair: "bob", hairColor: "#111827", shirt: "#FDE047", blush: true },
  { id: "a11", bg: ["#BAE6FD", "#0EA5E9"], skin: SKIN.deep, hair: "bald", hairColor: "#111827", shirt: "#F97316", beard: true, glasses: true },
  { id: "a12", bg: ["#FED7AA", "#FB923C"], skin: SKIN.light, hair: "hijab", hairColor: "#7C3AED", shirt: "#7C3AED" },
  { id: "a13", bg: ["#E9D5FF", "#A855F7"], skin: SKIN.tan, hair: "long", hairColor: "#111827", shirt: "#10B981" },
  { id: "a14", bg: ["#99F6E4", "#14B8A6"], skin: SKIN.wheat, hair: "curly", hairColor: "#57311A", shirt: "#E11D48", glasses: true },
  { id: "a15", bg: ["#FEF08A", "#EAB308"], skin: SKIN.brown, hair: "cap", hairColor: "#1D4ED8", shirt: "#FFFFFF", beard: true },
  { id: "a16", bg: ["#CBD5E1", "#64748B"], skin: SKIN.light, hair: "side", hairColor: "#A16207", shirt: "#0EA5E9", blush: true },
];

function HairBack({ a }: { a: AvatarDef }) {
  const c = a.hairColor;
  switch (a.hair) {
    case "long": return <path d="M26 44c0-16 10-26 24-26s24 10 24 26v34H26z" fill={c} />;
    case "bob": return <path d="M28 46c0-15 9-25 22-25s22 10 22 25v14c0 4-3 6-6 6H34c-3 0-6-2-6-6z" fill={c} />;
    case "hijab": return <path d="M24 50c0-18 11-30 26-30s26 12 26 30v34H24z" fill={c} />;
    case "bun": return <circle cx="50" cy="17" r="9" fill={c} />;
    default: return null;
  }
}

function HairFront({ a }: { a: AvatarDef }) {
  const c = a.hairColor;
  switch (a.hair) {
    case "short": return <path d="M31 44c0-12 8-21 19-21s19 9 19 21c-4-6-10-9-19-9s-15 3-19 9z" fill={c} />;
    case "side": return <path d="M31 46c-1-14 8-23 20-23 11 0 18 8 18 19-9-1-17-4-23-10-3 6-8 11-15 14z" fill={c} />;
    case "long": return <path d="M31 46c0-13 8-22 19-22s19 9 19 22c-6-4-11-10-13-15-5 7-14 12-25 15z" fill={c} />;
    case "bob": return <path d="M31 44c0-12 8-20 19-20s19 8 19 20c-10 0-26-3-30-9-2 3-5 6-8 9z" fill={c} />;
    case "bun": return <path d="M31 44c0-12 8-20 19-20s19 8 19 20c-5-5-11-8-19-8s-14 3-19 8z" fill={c} />;
    case "curly": return (
      <g fill={c}>
        {[[33, 36], [40, 29], [50, 26], [60, 29], [67, 36], [36, 43], [64, 43]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="7" />)}
      </g>
    );
    case "spiky": return <path d="M31 44l2-12 6 5 3-11 6 7 4-10 4 10 6-7 3 11 6-5 2 12c-5-5-11-8-19-8s-14 3-19 8z" fill={c} />;
    case "hijab": return <path d="M32 46c0-12 8-20 18-20s18 8 18 20c0 0-6-8-18-8s-18 8-18 8z" fill={c} opacity=".9" />;
    case "cap": return (
      <g fill={c}>
        <path d="M30 40c0-11 9-18 20-18s20 7 20 18z" />
        <rect x="44" y="37" width="32" height="5" rx="2.5" />
      </g>
    );
    default: return null;
  }
}

export function AvatarSvg({ id, size = 48, className = "" }: { id?: string; size?: number; className?: string }) {
  const a = AVATARS.find(x => x.id === id);
  if (!a) {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
        <rect width="100" height="100" rx="28" fill="#334155" />
        <circle cx="50" cy="40" r="16" fill="#94A3B8" />
        <path d="M20 92c2-18 15-28 30-28s28 10 30 28z" fill="#94A3B8" />
      </svg>
    );
  }
  const gid = `av-${a.id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a.bg[0]} />
          <stop offset="1" stopColor={a.bg[1]} />
        </linearGradient>
        <clipPath id={`${gid}-c`}><rect width="100" height="100" rx="28" /></clipPath>
      </defs>
      <g clipPath={`url(#${gid}-c)`}>
        <rect width="100" height="100" fill={`url(#${gid})`} />
        <HairBack a={a} />
        {/* body */}
        <path d="M18 104c2-20 15-31 32-31s30 11 32 31z" fill={a.shirt} />
        <path d="M43 66h14v9c0 4-3 6-7 6s-7-2-7-6z" fill={a.skin} />
        {/* head */}
        <ellipse cx="50" cy="47" rx="18" ry="20" fill={a.skin} />
        <ellipse cx="32" cy="49" rx="3" ry="4.5" fill={a.skin} />
        <ellipse cx="68" cy="49" rx="3" ry="4.5" fill={a.skin} />
        <HairFront a={a} />
        {/* face */}
        <circle cx="43" cy="49" r="2.2" fill="#1F2937" />
        <circle cx="57" cy="49" r="2.2" fill="#1F2937" />
        {a.blush && <><circle cx="39" cy="56" r="3" fill="#FB7185" opacity=".35" /><circle cx="61" cy="56" r="3" fill="#FB7185" opacity=".35" /></>}
        {a.beard
          ? <path d="M35 54c2 10 8 14 15 14s13-4 15-14c-4 4-9 5-15 5s-11-1-15-5z" fill={a.hairColor} />
          : null}
        <path d="M44 58c3 3 9 3 12 0" stroke="#7C2D12" strokeWidth="2" fill="none" strokeLinecap="round" />
        {a.glasses && (
          <g stroke="#111827" strokeWidth="1.8" fill="rgba(255,255,255,.18)">
            <circle cx="43" cy="49" r="5.5" />
            <circle cx="57" cy="49" r="5.5" />
            <path d="M48.5 49h3" />
          </g>
        )}
      </g>
    </svg>
  );
}

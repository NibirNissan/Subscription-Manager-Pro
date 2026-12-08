// Shared look for the shop pages: colours, type, buttons.
import { useEffect } from "react";

export const CSS = `
.sx{--ink:#0c0b0d;--paper:#f3efe8;--red:#c50337;--red2:#e0103f;--mute:rgba(243,239,232,.58);--line:rgba(243,239,232,.12);background:var(--ink);color:var(--paper);font-family:'Inter Tight',Inter,system-ui,sans-serif;overflow-x:clip;-webkit-font-smoothing:antialiased}
.sx .bn{font-family:'Hind Siliguri','Inter Tight',sans-serif}
.sx .serif{font-family:'Instrument Serif',Georgia,serif;font-style:italic;font-weight:400;letter-spacing:-.01em}
.sx .num{font-variant-numeric:tabular-nums}
.sx .eyebrow{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:var(--mute);font-weight:500}
.sx .btn{display:inline-flex;align-items:center;gap:.6rem;height:48px;padding:0 22px;border-radius:999px;background:var(--paper);color:var(--ink);font-weight:600;font-size:15px;transition:background .25s,transform .25s}
.sx .btn:hover{background:#fff;transform:translateY(-1px)}
.sx .btn-red{background:var(--red);color:#fff}
.sx .btn-red:hover{background:var(--red2)}
.sx .link{position:relative;font-weight:500}
.sx .link::after{content:"";position:absolute;left:0;right:0;bottom:-3px;height:1px;background:currentColor;transform:scaleX(0);transform-origin:right;transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.sx .link:hover::after,.sx .link[data-on="true"]::after{transform:scaleX(1);transform-origin:left}
.sx .row{transition:background .3s}
.sx .row:hover{background:rgba(12,11,13,.035)}
.sx .seg button{transition:color .2s,background .2s}
.sx .seg button[data-on="true"]{background:var(--ink);color:var(--paper)}
.sx .marq{display:flex;width:max-content;animation:sxm 60s linear infinite}
@keyframes sxm{to{transform:translateX(-50%)}}
@keyframes sxbar{from{width:0}to{width:100%}}
@keyframes sxcue{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
.sx .sxcue{display:inline-block;animation:sxcue 1.6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.sx .sxcue{animation:none}}
@media (prefers-reduced-motion: reduce){.sx .marq{animation:none}}
`;

export function useFonts() {
  useEffect(() => {
    const id = "sx-fonts";
    if (document.getElementById(id)) return;
    const l = document.createElement("link");
    l.id = id; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap";
    document.head.appendChild(l);
  }, []);
}

export function Wordmark() {
  return <span className="tracking-[-0.02em]"><span className="serif">The</span> <span className="font-semibold">Subspot</span></span>;
}


export const EASE = [0.2, 0.7, 0.2, 1] as const;

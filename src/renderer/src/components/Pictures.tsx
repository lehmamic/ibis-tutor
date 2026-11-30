// Pictures.tsx – The Ibis mascot, profile pictures and the graphics from the workbooks.
import { styled } from "next-yak";
import type { Profile } from "../../../shared/types.ts";
import type { Graphic as GraphicData } from "../../../shared/types.ts";

const IbisSvg = styled.svg`
  flex: none;
  .body { fill: var(--sheet); stroke: var(--ink); stroke-width: 2.4; }
  .wing { fill: var(--blue-soft); stroke: var(--ink); stroke-width: 2; }
  .beak { fill: none; stroke: var(--orange); stroke-width: 3.2; stroke-linecap: round; }
  .leg { stroke: var(--orange); stroke-width: 2.4; stroke-linecap: round; }
  .eye { fill: var(--ink); }
`;

// Our mascot: an ibis with its curved beak.
export function Ibis({ size = 40 }: { size?: number }) {
  return (
    <IbisSvg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <ellipse cx="30" cy="38" rx="15" ry="11" className="body" />
      <path d="M22 36 q8 -7 18 -2 q-6 8 -18 2z" className="wing" />
      <path d="M40 31 q4 -12 10 -14" className="body" fill="none" />
      <circle cx="50" cy="16" r="5.5" className="body" />
      <circle cx="51.5" cy="15" r="1.3" className="eye" />
      <path d="M55 17 q7 3 6 14" className="beak" />
      <line x1="27" y1="48" x2="25" y2="60" className="leg" />
      <line x1="33" y1="48" x2="35" y2="60" className="leg" />
    </IbisSvg>
  );
}

const Round = styled.span`
  border-radius: 50%;
  flex: none;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--blue-soft);
  color: var(--blue);
  font-family: var(--font-display);
  font-weight: 800;
  border: 2px solid var(--orange);
  img { width: 100%; height: 100%; object-fit: cover; }
`;

// Profile picture: a photo, a drawing (SVG) or an emoji.
export function Avatar({ profile, size = 40 }: { profile?: Pick<Profile, "avatar" | "nickname"> | null; size?: number }) {
  const a = profile?.avatar || "";
  return (
    <Round style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }} aria-hidden="true">
      {a.startsWith("data:image/") ? <img src={a} alt="" /> : a || (profile?.nickname || "?").slice(0, 1).toUpperCase()}
    </Round>
  );
}

const GraphicImage = styled.img`
  width: 100%;
  max-width: var(--graphic-max);
  height: auto;
  border-radius: var(--radius-md);
  background: #fff;
`;

// A graphic from the workbook that Claude redrew as SVG. We show it as a picture (<img>),
// so even a strange drawing can never run code inside the app.
export function Graphic({ graphic }: { graphic: GraphicData }) {
  return <GraphicImage src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(graphic.svg)} alt={graphic.alt} />;
}

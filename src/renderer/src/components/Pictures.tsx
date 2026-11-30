// Pictures.tsx – The Ibis mascot, profile pictures and the graphics from the workbooks.
import { useId } from "react";
import { styled } from "next-yak";
import type { Profile } from "../../../shared/types.ts";
import type { Graphic as GraphicData } from "../../../shared/types.ts";

const IbisSvg = styled.svg`
  flex: none;
  .head-a { stop-color: var(--ibis-head); }
  .head-b { stop-color: var(--ibis-head-end); }
  .beak-a { stop-color: var(--ibis-beak); }
  .beak-b { stop-color: var(--ibis-beak-end); }
  .bg-a { stop-color: var(--app-icon-bg); }
  .bg-b { stop-color: var(--app-icon-bg-end); }
  .crest { fill: var(--ibis-crest); }
  .eye { fill: var(--ibis-eye); }
  .pupil { fill: var(--ibis-pupil); }
  .bubble { fill: var(--app-icon-bubble); }
`;

// The head of Ibis: round head, a crest and the long curved beak. The same drawing as the app icon
// (resources/icon.svg), so the coordinates are in its 1024 grid. useId keeps gradient ids unique on a page.
function IbisHead({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id + "h"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="head-a" /><stop offset="1" className="head-b" /></linearGradient>
        <linearGradient id={id + "b"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="beak-a" /><stop offset="1" className="beak-b" /></linearGradient>
      </defs>
      <path d="M330 395 q-55 -30 -70 -85 q75 18 110 55z" className="crest" />
      <path d="M535 425 C 640 425 735 500 760 640 C 764 660 740 666 735 646 C 708 540 630 488 540 488 Z" fill={`url(#${id}b)`} />
      <circle cx="440" cy="455" r="115" fill={`url(#${id}h)`} />
      <circle cx="478" cy="430" r="25" className="eye" />
      <circle cx="485" cy="426" r="12" className="pupil" />
    </>
  );
}

// Our mascot: the head of an ibis with its curved beak.
export function Ibis({ size = 40 }: { size?: number }) {
  const id = useId();
  return (
    <IbisSvg viewBox="247 223 530 530" width={size} height={size} aria-hidden="true">
      <IbisHead id={id} />
    </IbisSvg>
  );
}

// The app icon: Ibis in a speech bubble (the tutor you talk to). The file version is resources/icon.svg.
export function AppIcon({ size = 40 }: { size?: number }) {
  const id = useId();
  return (
    <IbisSvg viewBox="100 100 824 824" width={size} height={size} aria-hidden="true">
      <defs>
        <clipPath id={id + "c"}><rect x="100" y="100" width="824" height="824" rx="185" /></clipPath>
        <linearGradient id={id + "g"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="bg-a" /><stop offset="1" className="bg-b" /></linearGradient>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect x="100" y="100" width="824" height="824" fill={`url(#${id}g)`} />
        <rect x="190" y="230" width="570" height="470" rx="150" className="bubble" />
        <path d="M300 650 L 250 810 L 440 690 Z" className="bubble" />
        <IbisHead id={id} />
      </g>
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

// Pictures.tsx – The Ibis mascot, profile pictures and the graphics from the workbooks.
import { useId } from "react";
import { styled } from "next-yak";
import type { Profile } from "../../../shared/types.ts";
import type { Graphic as GraphicData } from "../../../shared/types.ts";
import appIconUrl from "../assets/app-icon.png"; // made by scripts/make-icon.sh

const IbisSvg = styled.svg`
  flex: none;
  .head-a { stop-color: var(--ibis-head); }
  .head-b { stop-color: var(--ibis-head-end); }
  .beak-a { stop-color: var(--ibis-beak); }
  .beak-b { stop-color: var(--ibis-beak-end); }
  .crest { fill: var(--ibis-crest); }
  .eye { fill: var(--ibis-eye); }
  .pupil { fill: var(--ibis-pupil); }
`;

// The head of Ibis: round head, a crest and the long curved beak. The coordinates are in a 1024 grid. useId keeps gradient ids unique on a page.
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

const AppIconImg = styled.img`
  flex: none;
  display: block;
`;

// The app icon: Ibis reading a book. The same picture as the Dock icon (resources/icon-source.png),
// as a tile without margin and shadow.
export function AppIcon({ size = 40 }: { size?: number }) {
  return <AppIconImg src={appIconUrl} width={size} height={size} alt="" aria-hidden="true" />;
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

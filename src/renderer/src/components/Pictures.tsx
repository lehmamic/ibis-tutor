// Pictures.tsx – The Ibis mascot, profile pictures and the graphics from the workbooks.
import { useId } from "react";
import { styled } from "next-yak";
import type { Profile } from "../../../shared/types.ts";
import type { Graphic as GraphicData } from "../../../shared/types.ts";
import { IBIS_COPPER, IBIS_LINES } from "./ibisArt.ts";
import appIconUrl from "../assets/app-icon.png"; // made by scripts/make-icon.sh

const IbisSvg = styled.svg`
  flex: none;
  .face { fill: var(--ibis-head); }
  .lines { fill: var(--ibis-line); }
  .copper { fill: var(--ibis-beak); }
`;

// Ibis without the book: everything above the pages, plus the beak tip on the right.
const HEAD_CLIP = "M0 0 H1024 V600 H880 V505 H640 V565 H388 V505 H0 Z";
// The white of the face and neck (in the icon it is the tile showing through). The outlines cover its edge.
const FACE = "M292 340 L300 300 L325 262 L360 235 L410 214 L470 207 L530 212 L575 228 L612 258 L630 296 L590 305 L562 320 L552 350 L556 372 L572 390 L520 400 L478 402 L500 428 L545 482 L590 540 L612 590 L410 590 L422 550 L412 500 L352 450 L302 400 Z";

// Our mascot: the head of Ibis with the graduation cap, cut out of the app icon drawing (resources/ibis.svg).
// Vector, so it stays sharp at every size and follows the colour tokens --ibis-*.
export function Ibis({ size = 40 }: { size?: number }) {
  const id = useId();
  return (
    <IbisSvg viewBox="100 20 830 600" width={size} height={size} aria-hidden="true">
      <defs><clipPath id={id}><path d={HEAD_CLIP} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <path className="face" d={FACE} />
        <path className="copper" fillRule="evenodd" d={IBIS_COPPER} />
        <path className="lines" fillRule="evenodd" d={IBIS_LINES} />
      </g>
    </IbisSvg>
  );
}

const AppIconImg = styled.img`
  flex: none;
  display: block;
`;

// The app icon: Ibis reading a book. The same picture as the Dock icon (resources/ibis.svg),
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

import { styled } from 'next-yak';

import type { Graphic as GraphicData } from '../../../shared/views/content.ts';
import type { Profile } from '../../../shared/views/kids.ts';
import appIconUrl from '../assets/app-icon.png';
import ibisHeadUrl from '../assets/ibis-head.png';

const IbisImg = styled.img`
  flex: none;
  display: block;
  object-fit: contain;
  filter: var(--ibis-halo);
`;

export function Ibis({ size = 40 }: { size?: number }) {
  return <IbisImg src={ibisHeadUrl} width={size} height={size} alt="" aria-hidden="true" />;
}

const AppIconImg = styled.img`
  flex: none;
  display: block;
`;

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
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export function Avatar({
  profile,
  size = 40,
}: {
  profile?: Pick<Profile, 'avatar' | 'nickname'> | null;
  size?: number;
}) {
  const a = profile?.avatar || '';
  return (
    <Round style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }} aria-hidden="true">
      {a.startsWith('data:image/') ? <img src={a} alt="" /> : a || (profile?.nickname || '?').slice(0, 1).toUpperCase()}
    </Round>
  );
}

const GraphicImage = styled.img`
  width: 100%;
  max-width: var(--graphic-max);
  height: auto;
  border-radius: var(--radius-md);
  background: var(--figure-paper);
`;

// Why: Claude's SVG is shown as an <img>, so even a strange drawing can never run code inside the app.
export function Graphic({ graphic }: { graphic: GraphicData }) {
  return <GraphicImage src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(graphic.svg)} alt={graphic.alt} />;
}

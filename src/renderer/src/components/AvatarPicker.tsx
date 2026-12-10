// AvatarPicker.tsx – Choose a profile picture: from the gallery, drawn by Ibis (Claude) or a photo.
//
// Drawing takes Claude about half a minute. Meanwhile a pen draws on a little paper, the text says
// what Ibis is doing, and the rest of the form is locked (onBusyChange), so nobody saves or closes
// the window before the picture is done.
import { useEffect, useState } from 'react';

import { AVATAR_GALLERY, avatarUrl } from '../../../shared/views/avatars.ts';
import { drawAvatar as buildAvatar, shrinkPhoto } from '../lib/avatarDrawer.ts';
import { ibis } from '../store.tsx';
import {
  DrawingStage,
  Gallery,
  GroupTitle,
  Ideas,
  Result,
  SlowBar,
  StageText,
  Tabs,
  Tile,
} from './AvatarPicker.styled.tsx';
import { Camera, Check, Icon, Images, RotateCcw, TriangleAlert, WandSparkles } from './Icon.tsx';
import { Button, ButtonLabel, Muted, Notice, Row, Stack } from './ui.styled.tsx';

type Tab = 'gallery' | 'draw' | 'photo';
const TABS: [Tab, string, typeof Images][] = [
  ['gallery', 'Avatare', Images],
  ['draw', 'Ibis zeichnet', WandSparkles],
  ['photo', 'Foto', Camera],
];
const IDEAS = [
  'ein Ninja-Fuchs mit Stirnband im Wald',
  'ein Häschen unter Kirschblüten',
  'eine Piraten-Katze mit Strohhut auf dem Meer',
  'ein Baby-Drache beim Vulkan',
];
// What Ibis says while it draws, one after the other.
const STEPS = [
  'Ibis macht eine Skizze …',
  'Ibis mischt die Farben …',
  'Ibis malt die Augen zum Glänzen …',
  'Ibis zeichnet den Hintergrund …',
  'Gleich fertig, die letzten Striche …',
];
const EXPECTED_SECONDS = 40;

type Props = {
  value: string;
  onChange: (avatar: string) => void;
  onBusyChange: (busy: boolean) => void;
};

export function AvatarPicker({ value, onChange, onBusyChange }: Props) {
  const [tab, setTab] = useState<Tab>(
    value.startsWith('data:image/jpeg') || value.startsWith('data:image/png') ? 'photo' : 'gallery',
  );
  const [wish, setWish] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string[] | null>(null);

  async function draw() {
    if (!wish.trim() || drawing) return;
    setDrawing(true);
    setDrawn(null);
    setFallback(null);
    onBusyChange(true);
    try {
      const answer = await ibis.drawAvatar(wish);
      if (answer.ok) {
        const url = avatarUrl(answer.svg);
        setDrawn(url);
        onChange(url);
      } else {
        // Claude could not draw: offer two pictures from our own building kit instead.
        setFallback([0, 1].map((v) => buildAvatar(wish, v).url));
      }
    } finally {
      setDrawing(false);
      onBusyChange(false);
    }
  }

  return (
    <Stack $gap="var(--space-3)">
      <Tabs role="tablist" aria-label="Woher kommt dein Bild?">
        {TABS.map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            disabled={drawing && tab !== id}
            onClick={() => setTab(id)}
          >
            <Icon of={icon} size={16} /> {label}
          </button>
        ))}
      </Tabs>

      {tab === 'gallery' && (
        <Stack $gap="var(--space-4)" role="tabpanel" aria-label="Avatare">
          {AVATAR_GALLERY.map(({ group, avatars }) => (
            <Stack key={group} $gap="var(--space-2)">
              <GroupTitle>{group}</GroupTitle>
              <Gallery role="group" aria-label={group}>
                {avatars.map((a) => {
                  const url = avatarUrl(a.svg);
                  return (
                    <Choice key={a.id} url={url} name={a.name} chosen={value === url} onPick={() => onChange(url)} />
                  );
                })}
              </Gallery>
            </Stack>
          ))}
        </Stack>
      )}

      {tab === 'draw' && (
        <Stack $gap="var(--space-3)" role="tabpanel" aria-label="Ibis zeichnet">
          {drawing ? (
            <DrawingNow wish={wish} />
          ) : (
            <>
              <label htmlFor="avatar-wish">
                <Muted $small>Beschreib dein Wunschbild: ein Tier, Farben, Zubehör und wo es ist.</Muted>
              </label>
              <textarea
                id="avatar-wish"
                rows={2}
                maxLength={200}
                value={wish}
                onChange={(e) => setWish(e.target.value)}
                placeholder="z.B. ein blauer Fuchs mit Hut im Weltall"
              />
              <Ideas aria-label="Ideen">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" onClick={() => setWish(idea)}>
                    {idea}
                  </button>
                ))}
              </Ideas>
              <Row>
                <Button type="button" onClick={draw} disabled={!wish.trim()}>
                  <Icon of={drawn ? RotateCcw : WandSparkles} size={18} />{' '}
                  {drawn ? 'Nochmals zeichnen' : 'Ibis, zeichne mir das!'}
                </Button>
              </Row>
            </>
          )}
          {!drawing && drawn && (
            <Result role="status">
              <Choice
                url={drawn}
                name="Bild von Ibis"
                chosen={value === drawn}
                onPick={() => onChange(drawn)}
                size="var(--avatar-hero)"
              />
              <Stack $gap="var(--space-1)">
                <strong>Fertig! Das ist dein neues Bild.</strong>
                <Muted $small>Gefällt es dir nicht? Ändere die Beschreibung und lass Ibis nochmals zeichnen.</Muted>
              </Stack>
            </Result>
          )}
          {!drawing && fallback && (
            <Stack $gap="var(--space-2)">
              <Notice $tone="warm" role="alert">
                <Icon of={TriangleAlert} size={18} /> Ibis konnte gerade nicht zeichnen. Hier sind zwei Bilder aus dem
                Baukasten.
              </Notice>
              <Gallery>
                {fallback.map((url, i) => (
                  <Choice
                    key={i}
                    url={url}
                    name={'Baukasten-Bild ' + (i + 1)}
                    chosen={value === url}
                    onPick={() => onChange(url)}
                  />
                ))}
              </Gallery>
            </Stack>
          )}
        </Stack>
      )}

      {tab === 'photo' && (
        <Stack $gap="var(--space-2)" role="tabpanel" aria-label="Foto">
          <Row>
            <label>
              <ButtonLabel $variant="ghost">
                <Icon of={Camera} size={18} /> Foto wählen
              </ButtonLabel>
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) onChange(await shrinkPhoto(f));
                }}
              />
            </label>
          </Row>
          <Muted $small>
            Das Foto bleibt auf diesem Computer. Nimm lieber einen Avatar, wenn du die App mit Freunden teilst.
          </Muted>
        </Stack>
      )}
    </Stack>
  );
}

function Choice({
  url,
  name,
  chosen,
  onPick,
  size,
}: {
  url: string;
  name: string;
  chosen: boolean;
  onPick: () => void;
  size?: string;
}) {
  return (
    <Tile
      type="button"
      aria-pressed={chosen}
      aria-label={name}
      title={name}
      onClick={onPick}
      style={size ? { width: size } : undefined}
    >
      <img src={url} alt="" />
      {chosen && (
        <span className="tick">
          <Icon of={Check} size={14} />
        </span>
      )}
    </Tile>
  );
}

// The drawing paper: a pen draws a curly line over and over, the text changes every few seconds,
// and a bar fills up slowly. With "reduce motion" the pen stands still and only the paper glows.
function DrawingNow({ wish }: { wish: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const line = 'M30 110 C40 60 70 60 74 90 S100 130 110 90 S120 40 134 56';
  const step = STEPS[Math.min(STEPS.length - 1, Math.floor(seconds / 7))];
  const percent = Math.min(95, Math.round((seconds / EXPECTED_SECONDS) * 90));
  return (
    <DrawingStage role="status" aria-live="polite" aria-busy="true">
      <svg viewBox="0 0 160 160" aria-hidden="true" className={still ? 'still' : undefined}>
        <rect x="8" y="8" width="144" height="144" rx="18" className="paper" />
        <path d={line} className="line" pathLength={100} strokeDasharray="100" strokeDashoffset={still ? 0 : 100}>
          {!still && (
            <animate
              attributeName="stroke-dashoffset"
              values="100;0;0"
              keyTimes="0;0.8;1"
              dur="2.6s"
              repeatCount="indefinite"
            />
          )}
        </path>
        <g transform={still ? 'translate(134 56)' : undefined}>
          {/* a pencil held at an angle; its tip is at (0,0), so it follows the line exactly */}
          <g transform="rotate(-45)">
            <rect x="9" y="-4.5" width="32" height="9" rx="2" className="pen-body" />
            <polygon points="0,0 9,-4.5 9,4.5" className="pen-wood" />
            <polygon points="0,0 3.5,-1.8 3.5,1.8" className="pen-tip" />
          </g>
          {!still && (
            <animateMotion
              dur="2.6s"
              repeatCount="indefinite"
              keyPoints="0;1;1"
              keyTimes="0;0.8;1"
              calcMode="linear"
              path={line}
            />
          )}
        </g>
      </svg>
      <StageText>
        <strong>{step}</strong>
        <Muted $small>«{wish.trim().slice(0, 80)}»</Muted>
        <SlowBar $percent={percent} />
        <small>{seconds} s · Das dauert etwa eine halbe Minute. Bitte warte, bis das Bild fertig ist.</small>
      </StageText>
    </DrawingStage>
  );
}

import { useEffect, useState } from 'react';

import { failed } from '../../../shared/contracts/api.ts';
import { DEFAULT_OWN_AVATAR_NAME, OWN_AVATAR_NAME_LENGTH } from '../../../shared/contracts/kids.ts';
import { AVATAR_GALLERY } from '../../../shared/views/avatars.ts';
import type { NewOwnAvatar, OwnAvatar } from '../../../shared/views/kids.ts';
import { type AgentFailure, AVATAR_EXPECTED_SECONDS } from '../../../shared/views/setup.ts';
import { agentFailureText } from '../lib/agentFailureText.ts';
import { activeAgentOf } from '../lib/agentState.ts';
import { drawAvatar as buildAvatar, shrinkPhoto } from '../lib/avatarDrawer.ts';
import { svgUrl } from '../lib/svgUrl.ts';
import { useTools } from '../lib/useTools.ts';
import { ibis } from '../store.tsx';
import {
  ConfirmRemove,
  DrawingStage,
  Gallery,
  GroupTitle,
  Ideas,
  OwnTile,
  RemoveButton,
  Result,
  StageText,
  Tabs,
  Tile,
} from './AvatarPicker.styled.tsx';
import { Camera, Check, Icon, Images, RotateCcw, Trash2, TriangleAlert, WandSparkles, X } from './Icon.tsx';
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

type Props = {
  value: string;
  saved?: string;
  onChange: (avatar: string) => void;
  onBusyChange: (busy: boolean) => void;
  own: OwnAvatar[];
  onKeep: (avatar: NewOwnAvatar) => Promise<string | null>;
  onRemove: (id: string) => Promise<string | null>;
};

const UNKNOWN_AGENT = { id: 'claude', program: 'Ibis' };

const wishName = (wish: string) => wish.trim().slice(0, OWN_AVATAR_NAME_LENGTH) || DEFAULT_OWN_AVATAR_NAME;

export function AvatarPicker({ value, saved, onChange, onBusyChange, own, onKeep, onRemove }: Props) {
  const [tab, setTab] = useState<Tab>(
    value.startsWith('data:image/jpeg') || value.startsWith('data:image/png') ? 'photo' : 'gallery',
  );
  const [wish, setWish] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string[] | null>(null);
  const [tools] = useTools();
  const [failure, setFailure] = useState<AgentFailure | null>(null);
  const failureText = agentFailureText(failure ?? 'failed', activeAgentOf(tools) ?? UNKNOWN_AGENT);
  const [keepNotice, setKeepNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<OwnAvatar | null>(null);
  const [keptBuilder, setKeptBuilder] = useState<string | null>(null);
  const isProtected = (picture: string) => picture === value || picture === saved;
  const anyProtected = own.some((a) => isProtected(a.picture));

  async function keep(avatar: NewOwnAvatar) {
    setKeepNotice(await onKeep(avatar));
  }

  async function remove(avatar: OwnAvatar) {
    setRemoving(null);
    setKeepNotice(await onRemove(avatar.id));
  }

  async function pickBuilder(url: string) {
    onChange(url);
    if (keptBuilder === url) return;
    const added = !own.some((a) => a.picture === url);
    const earlier = keptBuilder && keptBuilder !== saved ? own.find((a) => a.picture === keptBuilder) : undefined;
    setKeptBuilder(added ? url : null);
    const notice = earlier ? await onRemove(earlier.id) : null;
    if (notice) setKeepNotice(notice);
    else await keep({ picture: url, name: wishName(wish), source: 'builder' });
  }

  function offerFallback(reason: AgentFailure) {
    setFailure(reason);
    setFallback([0, 1].map((v) => buildAvatar(wish, v).url));
  }

  async function draw() {
    if (!wish.trim() || drawing) return;
    setDrawing(true);
    setDrawn(null);
    setFallback(null);
    setKeptBuilder(null);
    setFailure(null);
    setKeepNotice(null);
    onBusyChange(true);
    try {
      const answer = await ibis.drawAvatar(wish);
      if (failed(answer)) offerFallback('failed');
      else if (answer.ok) {
        const url = svgUrl(answer.svg);
        setDrawn(url);
        onChange(url);
        await keep({ picture: url, name: wishName(wish), source: 'drawn' });
      } else if (answer.reason !== 'cancelled') offerFallback(answer.reason);
    } catch {
      offerFallback('failed');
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
          {own.length > 0 && (
            <Stack $gap="var(--space-2)">
              <GroupTitle>Meine Bilder</GroupTitle>
              <Gallery role="group" aria-label="Meine Bilder">
                {own.map((a) => (
                  <OwnTile key={a.id}>
                    <Choice
                      url={a.picture}
                      name={a.name}
                      chosen={value === a.picture}
                      onPick={() => onChange(a.picture)}
                    />
                    {!isProtected(a.picture) && (
                      <RemoveButton
                        type="button"
                        aria-label={'Bild löschen: ' + a.name}
                        title="Bild löschen"
                        onClick={() => setRemoving(a)}
                      >
                        <Icon of={Trash2} size={12} />
                      </RemoveButton>
                    )}
                  </OwnTile>
                ))}
              </Gallery>
              {removing && (
                <ConfirmRemove role="alertdialog" aria-label="Bild löschen">
                  <span>«{removing.name}» wirklich löschen?</span>
                  <Row>
                    <Button type="button" $small onClick={() => void remove(removing)}>
                      Ja, löschen
                    </Button>
                    <Button type="button" $small $variant="ghost" autoFocus onClick={() => setRemoving(null)}>
                      Nein
                    </Button>
                  </Row>
                </ConfirmRemove>
              )}
              {anyProtected && <Muted $small>Dein Profilbild kannst du nicht löschen. Wähle zuerst ein anderes.</Muted>}
            </Stack>
          )}
          {AVATAR_GALLERY.map(({ group, avatars }) => (
            <Stack key={group} $gap="var(--space-2)">
              <GroupTitle>{group}</GroupTitle>
              <Gallery role="group" aria-label={group}>
                {avatars.map((a) => {
                  const url = svgUrl(a.svg);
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
            <DrawingNow wish={wish} onCancel={() => void ibis.cancelAvatar()} />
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
                  <Icon of={drawn || failure ? RotateCcw : WandSparkles} size={18} />{' '}
                  {failure ? 'Nochmals versuchen' : drawn ? 'Nochmals zeichnen' : 'Ibis, zeichne mir das!'}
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
                <Icon of={TriangleAlert} size={18} />
                <Stack $gap="var(--space-1)">
                  <strong>Ibis konnte gerade nicht zeichnen. {failureText.what}</strong>
                  <span>{failureText.kid}</span>
                </Stack>
              </Notice>
              <Muted $small>Oder nimm eins von diesen zwei Bildern aus dem Baukasten:</Muted>
              <Gallery>
                {fallback.map((url, i) => (
                  <Choice
                    key={i}
                    url={url}
                    name={'Baukasten-Bild ' + (i + 1)}
                    chosen={value === url}
                    onPick={() => void pickBuilder(url)}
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
                  if (!f) return;
                  const picture = await shrinkPhoto(f);
                  onChange(picture);
                  await keep({ picture, name: 'Foto', source: 'photo' });
                }}
              />
            </label>
          </Row>
          <Muted $small>
            Das Foto bleibt auf diesem Computer. Nimm lieber einen Avatar, wenn du die App mit Freunden teilst.
          </Muted>
        </Stack>
      )}

      {keepNotice && (
        <Notice $tone="warm" role="status">
          <Icon of={TriangleAlert} size={18} />
          <span>{keepNotice}</span>
        </Notice>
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

function DrawingNow({ wish, onCancel }: { wish: string; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const line = 'M30 110 C40 60 70 60 74 90 S100 130 110 90 S120 40 134 56';
  const slow = seconds >= AVATAR_EXPECTED_SECONDS;
  return (
    <DrawingStage aria-busy="true">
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
          {/* Why: the pencil tip is at (0,0), so it follows the line exactly */}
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
        <strong role="status" aria-live="polite">
          {slow ? 'Das dauert länger als sonst …' : 'Ibis zeichnet dein Bild …'}
        </strong>
        <Muted $small>«{wish.trim().slice(0, 80)}»</Muted>
        <small>
          <span aria-hidden="true">{seconds} s · </span>
          {slow
            ? 'Du kannst noch etwas warten oder abbrechen.'
            : `Meist dauert es etwa ${AVATAR_EXPECTED_SECONDS} Sekunden.`}
        </small>
        <Row>
          <Button
            type="button"
            $small
            $variant="ghost"
            disabled={cancelling}
            onClick={() => {
              setCancelling(true);
              onCancel();
            }}
          >
            <Icon of={X} size={16} /> {cancelling ? 'Wird abgebrochen …' : 'Abbrechen'}
          </Button>
        </Row>
      </StageText>
    </DrawingStage>
  );
}

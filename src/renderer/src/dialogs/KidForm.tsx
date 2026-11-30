// KidForm.tsx – The form for a kid's profile: nickname, picture, and (for parents) age, class, goal, time and subjects.
// Used by Welcome (first kid), the parents' area (add or edit a kid) and "Profil bearbeiten" (the kid itself).
import { useState } from "react";
import { styled } from "next-yak";
import type { NewKid, Profile } from "../../../shared/types.ts";
import { ibis } from "../store.tsx";
import { Avatar } from "../components/Pictures.tsx";
import { Button, ButtonLabel, Field, FieldGroup, Grid, Muted, Row, Stack } from "../components/ui.styled.tsx";
import { AVATAR_GROUPS, drawAvatar, shrinkPhoto, svgToUrl } from "../lib/avatarDrawer.ts";
import { Camera, Icon, Sparkles } from "../components/Icon.tsx";

const AvatarGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
  gap: var(--space-1-5);
  button {
    font-size: var(--text-2xl);
    padding: 4px;
    border-radius: var(--radius-md);
    border: 1.5px solid var(--line);
    background: var(--paper);
    cursor: pointer;
  }
  button[aria-pressed="true"] { border-color: var(--orange); background: var(--orange-soft); }
`;
const Suggestion = styled.button`
  padding: 3px;
  border-radius: 50%;
  border: 1.5px solid var(--line);
  background: transparent;
  cursor: pointer;
`;

export const SUBJECT_CHOICES: [string, string][] = [["fr", "Französisch"], ["ma", "Mathe"], ["en", "Englisch"], ["nmg", "NMG"], ["de", "Deutsch"], ["gy", "Gymi-Vorbereitung"]];

type Props = {
  start?: Profile;          // the kid to edit (empty = new kid)
  parents: boolean;         // parents may change everything, the kid only nickname and picture
  submitLabel: string;
  onSubmit: (data: NewKid) => Promise<void>;
};

export function KidForm({ start, parents, submitLabel, onSubmit }: Props) {
  const [nickname, setNickname] = useState(start?.nickname ?? "");
  const [avatar, setAvatar] = useState(start?.avatar ?? "🦉");
  const [age, setAge] = useState(start?.age ?? 11);
  const [grade, setGrade] = useState(start?.grade ?? "5. Klasse");
  const [goal, setGoal] = useState(start?.goal ?? "");
  const [maxMinutes, setMaxMinutes] = useState(start?.maxMinutes ?? 30);
  const [subjects, setSubjects] = useState<string[]>(["fr", "ma", "en", "nmg", "de"]);
  const [wish, setWish] = useState("");
  const [suggestions, setSuggestions] = useState<{ url: string; byClaude?: boolean }[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [found, setFound] = useState<string[] | null>(null);

  // "Ibis, zeichne mir das!": two drawings from our own drawer right away, plus one from Claude if available.
  async function draw() {
    if (!wish.trim()) return;
    const own = [0, 1].map((v) => drawAvatar(wish, v));
    setFound(own[0].found);
    setSuggestions(own);
    setDrawing(true);
    const fromClaude = await ibis.drawAvatar(wish);
    setDrawing(false);
    if (fromClaude.ok) setSuggestions([{ url: svgToUrl(fromClaude.svg), byClaude: true }, ...own]);
  }

  return (
    <form onSubmit={async (e) => { e.preventDefault(); await onSubmit({ nickname, avatar, age, grade, goal, maxMinutes, subjects }); }}>
      <Stack>
        <Row><Avatar profile={{ avatar, nickname: nickname || "?" }} size={72} /><Muted $small>So sieht dein Profilbild aus.</Muted></Row>
        <Field>Nickname<input value={nickname} onChange={(e) => setNickname(e.target.value)} required maxLength={20} placeholder="z.B. Levi_11" /></Field>

        <FieldGroup>
          <span>Bild</span>
          <Row>
            <label>
              <ButtonLabel $variant="ghost" $small><Icon of={Camera} size={16} /> Foto wählen</ButtonLabel>
              <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setAvatar(await shrinkPhoto(f)); }} />
            </label>
            <Muted $small>oder einen Avatar:</Muted>
          </Row>
          {AVATAR_GROUPS.map(([group, list]) => (
            <Stack key={group} $gap="4px">
              <Muted $small>{group}</Muted>
              <AvatarGrid role="group" aria-label={group}>
                {list.map((a) => <button key={a} type="button" aria-pressed={avatar === a} aria-label={"Avatar " + a} onClick={() => setAvatar(a)}>{a}</button>)}
              </AvatarGrid>
            </Stack>
          ))}
        </FieldGroup>

        <FieldGroup>
          <span><Icon of={Sparkles} size={16} /> Oder beschreib deinen Avatar</span>
          <textarea rows={2} maxLength={200} value={wish} onChange={(e) => setWish(e.target.value)} placeholder="z.B. ein blauer Fuchs mit Hut im Weltall" />
          <Row><Button type="button" onClick={draw} disabled={drawing}><Icon of={Sparkles} size={18} /> Ibis, zeichne mir das!</Button>{drawing && <Muted $small>Claude zeichnet …</Muted>}</Row>
          {suggestions.length > 0 && (
            <Row>
              {suggestions.map((s, i) => (
                <Suggestion key={i} type="button" aria-label={"Vorschlag " + (i + 1)} title={s.byClaude ? "von Claude gezeichnet" : "von Ibis gebaut"} onClick={() => setAvatar(s.url)}>
                  <Avatar profile={{ avatar: s.url, nickname: "" }} size={64} />
                </Suggestion>
              ))}
            </Row>
          )}
          {found && <Muted $small>{found.length ? "Ibis hat erkannt: " + found.join(", ") + ". Tipp auf deinen Liebling!" : "Nenn ein Tier, Farben, Zubehör (Hut, Schwert …) oder einen Ort (Weltall, Meer …)."}</Muted>}
        </FieldGroup>

        {parents ? (
          <>
            <Grid $min="140px">
              <Field>Alter<input type="number" min={6} max={20} value={age} onChange={(e) => setAge(Number(e.target.value))} /></Field>
              <Field>Klasse<input value={grade} onChange={(e) => setGrade(e.target.value)} /></Field>
              <Field>Ziel<input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="z.B. Gymi" /></Field>
              <Field>Höchstens Min. pro Tag<input type="number" min={10} max={120} step={5} value={maxMinutes} onChange={(e) => setMaxMinutes(Number(e.target.value))} /></Field>
            </Grid>
            {!start && (
              <FieldGroup>
                <legend>Welche Fächer?</legend>
                <Row>
                  {SUBJECT_CHOICES.map(([id, name]) => (
                    <label key={id}>
                      <input type="checkbox" style={{ width: "auto" }} checked={subjects.includes(id)}
                        onChange={(e) => setSubjects(e.target.checked ? [...subjects, id] : subjects.filter((s) => s !== id))} /> {name}
                    </label>
                  ))}
                </Row>
              </FieldGroup>
            )}
          </>
        ) : (
          <Muted $small>Alter, Klasse, Ziel und Lernzeit stellen deine Eltern im Eltern-Bereich ein.</Muted>
        )}
        <Muted $small>Das Foto bleibt auf diesem Computer. Nimm lieber einen Avatar, wenn du die App mit Freunden teilst.</Muted>
        <Row><Button type="submit">{submitLabel}</Button></Row>
      </Stack>
    </form>
  );
}

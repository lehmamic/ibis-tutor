// Welcome.tsx – The very first start: no kids yet. A parent sets a password and adds the first kid.
import { useState } from "react";
import { styled } from "next-yak";
import { failed } from "../../../shared/types.ts";
import { AppIcon } from "../components/Pictures.tsx";
import { Button, Field, Muted, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { ibis } from "../store.tsx";
import { KidForm } from "./KidForm.tsx";

const Center = styled.div`
  max-width: var(--dialog-narrow);
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;

export function Welcome({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"password" | "kid">("password");
  const [pw, setPw] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");

  async function savePassword() {
    if (pw !== repeat) return setError("Die beiden Passwörter sind nicht gleich.");
    const has = await ibis.hasParentPassword();
    const r = has ? ((await ibis.parentLogin(pw)) ? true : { error: "Falsches Passwort." }) : await ibis.setParentPassword(pw);
    if (failed(r)) return setError(r.error);
    setError("");
    setStep("kid");
  }

  return (
    <Center>
      <Sheet>
        <Row><AppIcon size={64} /><div><h1>Willkommen bei Ibis Tutor</h1><Muted>Lernen planen, üben und dabei Lerntricks lernen.</Muted></div></Row>
        {step === "password" ? (
          <form onSubmit={(e) => { e.preventDefault(); savePassword(); }}>
            <Stack $gap="10px">
              <h2>1. Eltern-Passwort</h2>
              <Muted $small>Kinder werden von den Eltern angelegt. Mit diesem Passwort öffnest du später den Eltern-Bereich.</Muted>
              <Field>Passwort<input type="password" autoFocus required minLength={4} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
              <Field>Nochmals<input type="password" required minLength={4} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" /></Field>
              {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
              <Row><Button type="submit">Weiter</Button></Row>
            </Stack>
          </form>
        ) : (
          <Stack $gap="10px">
            <h2>2. Erstes Kind</h2>
            <KidForm parents submitLabel="Los geht's" onSubmit={async (d) => {
              const r = await ibis.createKid(d);
              if (failed(r)) return setError(r.error);
              onDone();
            }} />
            {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
          </Stack>
        )}
      </Sheet>
    </Center>
  );
}

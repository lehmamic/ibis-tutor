// MissingFolder.tsx – The data folder the parents chose is not there (e.g. an external drive that is not plugged in).
// The app shows only this message and touches no files, so nothing looks like a first start.
import { useState } from "react";
import { styled } from "next-yak";
import { failed } from "../../../shared/types.ts";
import { AppIcon } from "../components/Pictures.tsx";
import { Button, Muted, Row, Sheet, Stack } from "../components/ui.styled.tsx";
import { FolderPath } from "../pages/parents/parents.styled.tsx";
import { ibis } from "../store.tsx";

const Center = styled.div`
  max-width: var(--dialog-narrow);
  margin: var(--space-7) auto;
  padding: 0 var(--space-4);
`;

export function MissingFolder({ folder }: { folder: string }) {
  const [error, setError] = useState("");
  const act = async (work: Promise<unknown>) => { const r = await work; if (failed(r)) setError((r as { error: string }).error); };
  return (
    <Center>
      <Sheet>
        <Row><AppIcon size={64} /><h1>Datenordner nicht gefunden</h1></Row>
        <Stack $gap="10px">
          <Muted>Ibis Tutor findet den Ordner mit den Daten nicht:</Muted>
          <FolderPath>{folder}</FolderPath>
          <Muted $small>Liegt er auf einem externen Laufwerk oder im Netz? Dann schliess es an und versuch es nochmals.
            Mit «Standardordner verwenden» startet Ibis Tutor mit dem Ordner ~/.ibis-tutor. Der gewählte Ordner bleibt, wie er ist.</Muted>
          {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
          <Row>
            <Button onClick={() => act(ibis.retryDataFolder())}>Nochmals versuchen</Button>
            <Button $variant="ghost" onClick={() => act(ibis.useDefaultDataFolder())}>Standardordner verwenden</Button>
          </Row>
        </Stack>
      </Sheet>
    </Center>
  );
}

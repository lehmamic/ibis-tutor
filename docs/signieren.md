# App signieren und notarisieren

Der Release-Workflow signiert die macOS-App mit einem Apple-Zertifikat «Developer ID Application» und lässt sie von Apple notarisieren. Dann öffnet macOS die App ohne Warnung, und niemand muss sie im Terminal freigeben.

Nur der Release signiert. Der Build-Workflow der Pull Requests packt die App ohne Signatur (auch nicht ad hoc); sein `.dmg` zeigt nur, dass das Packen klappt. Zum Ausprobieren auf dem Mac packt `npm run dist:unsigned` die App ad hoc signiert, ihr `.dmg` blockiert macOS beim ersten Start, wie im README unter «Installieren» beschrieben.

## Wie es läuft

- `electron-builder.yml`: Hardened Runtime an, die zwei Berechtigungen aus `signing/entitlements.mac.plist` (was Electron braucht: JIT und eigene Frameworks laden).
- electron-builder findet das Zertifikat selbst: auf GitHub über `CSC_LINK`, auf dem Mac im Schlüsselbund.
- Notarisiert wird, sobald `APPLE_API_KEY`, `APPLE_API_KEY_ID` und `APPLE_API_ISSUER` gesetzt sind. electron-builder schickt die App an Apple, wartet auf das Ergebnis und heftet das Ticket an die App (Stapling).
- `.github/workflows/release.yml` ruft `build.yml` mit `sign: true` auf. Fehlt ein Secret, bricht der Lauf ab, statt eine unsignierte App zu veröffentlichen. Danach prüft der Lauf Signatur, Gatekeeper und Ticket (`codesign`, `spctl`, `stapler`).

## Einmal einrichten

Das braucht ein bezahltes Apple Developer Program. Das Zertifikat «Developer ID» darf nur der Account Holder erstellen.

### 1. Zertifikat «Developer ID Application»

1. Auf dem Mac die **Schlüsselbundverwaltung** öffnen → Menü «Schlüsselbundverwaltung» → «Zertifikatsassistent» → «Zertifikat einer Zertifizierungsinstanz anfordern…». E-Mail und Name eintragen, «Auf der Festplatte sichern» wählen. Das ergibt `CertificateSigningRequest.certSigningRequest`.
2. Auf [developer.apple.com → Certificates](https://developer.apple.com/account/resources/certificates/list) auf «+» klicken, **Developer ID Application** wählen (Profile Type **G2 Sub-CA**) und die Datei aus Schritt 1 hochladen.
3. Das Zertifikat (`developerID_application.cer`) herunterladen und doppelklicken. Es landet im Schlüsselbund «Anmeldung», zusammen mit dem privaten Schlüssel aus Schritt 1.
4. Prüfen: `security find-identity -v -p codesigning` zeigt `Developer ID Application: <Name> (<Team-ID>)`.
5. Exportieren: In der Schlüsselbundverwaltung unter «Meine Zertifikate» das Zertifikat aufklappen (der private Schlüssel muss darunter hängen), Rechtsklick → «Exportieren…» → Format `.p12`, z.B. `~/Desktop/developer-id.p12`, und ein starkes Passwort vergeben.

Die `.p12`-Datei und das Passwort sind geheim: nicht ins Repository, nicht in Chats, nach dem Eintragen in GitHub die Datei löschen. Das Zertifikat bleibt im Schlüsselbund.

### 2. App-Store-Connect-API-Key (für die Notarisierung)

1. [App Store Connect → Benutzer und Zugriff → Integrationen → App Store Connect API](https://appstoreconnect.apple.com/access/integrations/api) → Reiter «Team-Schlüssel» → «+».
2. Name z.B. `ibis-tutor-notarize`, Zugriff **Developer**.
3. `AuthKey_<KeyID>.p8` herunterladen. Das geht nur einmal.
4. Notieren: die **Key ID** (Spalte «Schlüssel-ID») und die **Issuer ID** (oben über der Tabelle).

### 3. Secrets in GitHub eintragen

Im Repository unter Settings → Secrets and variables → Actions, oder im Terminal mit `gh` (fragt den Wert ab oder liest ihn aus der Datei, er landet nicht in der Shell-History):

```sh
base64 -i ~/Desktop/developer-id.p12 | gh secret set MAC_CERTS
gh secret set MAC_CERTS_PASSWORD                  # Passwort vom .p12-Export eintippen
gh secret set APPLE_API_KEY_P8 < ~/Downloads/AuthKey_XXXXXXXXXX.p8
gh secret set APPLE_API_KEY_ID                    # Key ID eintippen
gh secret set APPLE_API_ISSUER                    # Issuer ID eintippen
rm ~/Desktop/developer-id.p12
```

| Secret | Inhalt |
|---|---|
| `MAC_CERTS` | `.p12` mit Zertifikat und privatem Schlüssel, base64 |
| `MAC_CERTS_PASSWORD` | Passwort der `.p12` |
| `APPLE_API_KEY_P8` | Inhalt von `AuthKey_<KeyID>.p8` |
| `APPLE_API_KEY_ID` | Key ID |
| `APPLE_API_ISSUER` | Issuer ID |

`AuthKey_*.p8` gut aufbewahren, zum Beispiel im Passwortmanager. Apple gibt ihn nicht ein zweites Mal heraus.

### 4. Ausprobieren

Version hochzählen, Release starten (Actions → Release → Run workflow). Das Notarisieren dauert meist ein paar Minuten. Danach das `.dmg` herunterladen und installieren: Die App muss ohne Warnung starten. Im Terminal:

```sh
spctl --assess --type execute -vv "/Applications/Ibis Tutor.app"
# erwartet: accepted, source=Notarized Developer ID
```

## Lokal signieren

Mit dem Zertifikat im Schlüsselbund signiert `npm run dist` die App lokal. Ohne Zertifikat bricht es mit einer Fehlermeldung ab, statt eine unsignierte App zu packen. Notarisiert wird nur, wenn die drei `APPLE_API_*`-Variablen gesetzt sind (`APPLE_API_KEY` ist der Pfad zur `.p8`-Datei). Ohne Zertifikat packt `npm run dist:unsigned` die App ad hoc signiert.

## Wenn es klemmt

- **Zertifikat läuft ab** (nach 5 Jahren): neues erstellen wie oben, `MAC_CERTS` und `MAC_CERTS_PASSWORD` ersetzen. Bereits ausgelieferte, notarisierte Versionen laufen weiter.
- **Notarisierung schlägt fehl**: Das Log im Release-Lauf zeigt die Submission-ID. Mit `xcrun notarytool log <id> --key <p8> --key-id <KeyID> --issuer <IssuerID>` holt man Apples Begründung.
- **«cannot find valid Developer ID Application identity»**: `MAC_CERTS` enthält nur das Zertifikat ohne privaten Schlüssel. In der Schlüsselbundverwaltung beim Export das Zertifikat unter «Meine Zertifikate» wählen.

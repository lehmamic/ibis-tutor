# Signing and notarizing the app

The release workflow signs the macOS app with an Apple certificate «Developer ID Application» and has Apple notarize it. Then macOS opens the app without a warning, and nobody has to allow it in the terminal.

Only the release signs. The build workflow for pull requests packs the app without a signature (not even ad hoc), as a folder for one architecture or, with the label `full-build`, as a `.dmg`; both only show that packing works. To try the app on a Mac, `npm run dist:unsigned` packs it with an ad hoc signature. macOS blocks its `.dmg` on the first start, as described in the README under "Installing" → "Older or self-packed versions".

## How it works

- `electron-builder.yml`: Hardened Runtime is on, with the two permissions from `signing/entitlements.mac.plist` (what Electron needs: JIT and loading its own frameworks).
- electron-builder finds the certificate by itself: on GitHub through `CSC_LINK`, on the Mac in the keychain.
- The app is notarized as soon as `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` are set. electron-builder sends the app to Apple, waits for the result and attaches the ticket to the app (stapling).
- `.github/workflows/release.yml` calls `build.yml` with `sign: true`. If a secret is missing, the run stops instead of publishing an unsigned app. After that, the run checks the signature, Gatekeeper and the ticket (`codesign`, `spctl`, `stapler`).

## Set up once

This needs a paid Apple Developer Program. Only the Account Holder may create the «Developer ID» certificate.

### 1. Certificate «Developer ID Application»

1. On the Mac, open **Keychain Access** → menu «Keychain Access» → «Certificate Assistant» → «Request a Certificate From a Certificate Authority…». Enter your email and name, choose «Saved to disk». This gives you `CertificateSigningRequest.certSigningRequest`.
2. On [developer.apple.com → Certificates](https://developer.apple.com/account/resources/certificates/list) click «+», choose **Developer ID Application** (Profile Type **G2 Sub-CA**) and upload the file from step 1.
3. Download the certificate (`developerID_application.cer`) and double-click it. It goes into the keychain «Login», together with the private key from step 1.
4. Check: `security find-identity -v -p codesigning` shows `Developer ID Application: <Name> (<Team-ID>)`.
5. Export: In Keychain Access, under «My Certificates», expand the certificate (the private key must hang below it), right-click → «Export…» → format `.p12`, e.g. `~/Desktop/developer-id.p12`, and set a strong password.

The `.p12` file and the password are secret: not in the repository, not in chats, and delete the file after you have put it into GitHub. The certificate stays in the keychain.

### 2. App Store Connect API key (for notarizing)

1. [App Store Connect → Users and Access → Integrations → App Store Connect API](https://appstoreconnect.apple.com/access/integrations/api) → tab «Team Keys» → «+».
2. Name e.g. `ibis-tutor-notarize`, access **Developer**.
3. Download `AuthKey_<KeyID>.p8`. You can do this only once.
4. Write down: the **Key ID** (column «Key ID») and the **Issuer ID** (at the top, above the table).

### 3. Put the secrets into GitHub

In the repository under Settings → Secrets and variables → Actions, or in the terminal with `gh` (it asks for the value or reads it from the file, so it does not end up in the shell history):

```sh
base64 -i ~/Desktop/developer-id.p12 | gh secret set MAC_CERTS
gh secret set MAC_CERTS_PASSWORD                  # type the password from the .p12 export
gh secret set APPLE_API_KEY_P8 < ~/Downloads/AuthKey_XXXXXXXXXX.p8
gh secret set APPLE_API_KEY_ID                    # type the Key ID
gh secret set APPLE_API_ISSUER                    # type the Issuer ID
rm ~/Desktop/developer-id.p12
```

| Secret | Content |
|---|---|
| `MAC_CERTS` | `.p12` with certificate and private key, base64 |
| `MAC_CERTS_PASSWORD` | password of the `.p12` |
| `APPLE_API_KEY_P8` | content of `AuthKey_<KeyID>.p8` |
| `APPLE_API_KEY_ID` | Key ID |
| `APPLE_API_ISSUER` | Issuer ID |

Keep `AuthKey_*.p8` safe, for example in the password manager. Apple does not give it out a second time.

### 4. Try it

Bump the version, start the release (Actions → Release → Run workflow). Notarizing usually takes a few minutes. Then download the `.dmg` and install it: The app must start without a warning. In the terminal:

```sh
spctl --assess --type execute -vv "/Applications/Ibis Tutor.app"
# expected: accepted, source=Notarized Developer ID
```

## Signing locally

With the certificate in the keychain, `npm run dist` signs the app locally. Without a certificate it stops with an error message instead of packing an unsigned app. The app is notarized only if the three `APPLE_API_*` variables are set (`APPLE_API_KEY` is the path to the `.p8` file). Without a certificate, `npm run dist:unsigned` packs the app with an ad hoc signature.

## When something gets stuck

- **Certificate expires** (after 5 years): create a new one as above, replace `MAC_CERTS` and `MAC_CERTS_PASSWORD`. Notarized versions that were already shipped keep working.
- **Notarizing fails**: The log in the release run shows the submission ID. With `xcrun notarytool log <id> --key <p8> --key-id <KeyID> --issuer <IssuerID>` you get Apple's reason.
- **«cannot find valid Developer ID Application identity»**: `MAC_CERTS` contains only the certificate without the private key. In Keychain Access, choose the certificate under «My Certificates» when you export.

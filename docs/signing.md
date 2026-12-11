# Signing and notarizing the app

This document explains how the macOS app is signed and notarized, how to set up the certificate and the secrets once, and how to fix common failures.

## Overview

The release workflow signs the macOS app with an Apple certificate «Developer ID Application» and has Apple notarize it. macOS then opens the app without a warning, and nobody has to allow it in the terminal.

| Build | Signature | Result |
|---|---|---|
| Release (`.github/workflows/release.yml`) | Developer ID, notarized | Published `.dmg` |
| Pull request (`build.yml`) | None, not even ad hoc | A folder for one architecture, or with the label `full-build` a `.dmg`; both only show that packing works |
| Local `npm run dist` | Developer ID from the keychain | Signed app; notarized only with the `APPLE_API_*` variables |
| Local `npm run dist:unsigned` | Ad hoc | An app to try on a Mac; macOS blocks its `.dmg` on the first start (README, "Installing" → "Older or self-packed versions") |

## How it works

- `electron-builder.yml` turns on the Hardened Runtime, with the two permissions from `signing/entitlements.mac.plist` that Electron needs: JIT and loading its own frameworks.
- electron-builder finds the certificate by itself: on GitHub through `CSC_LINK`, on the Mac in the keychain.
- The app is notarized as soon as `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` are set. electron-builder sends the app to Apple, waits for the result and attaches the ticket to the app (stapling).
- `.github/workflows/release.yml` calls `build.yml` with `sign: true`.
  - If a secret is missing, the run stops instead of publishing an unsigned app.
  - Afterwards the run checks the signature, Gatekeeper and the ticket (`codesign`, `spctl`, `stapler`).

## Set up once

Prerequisites: a paid Apple Developer Program. Only the Account Holder may create the «Developer ID» certificate.

### 1. Certificate «Developer ID Application»

1. On the Mac, open **Keychain Access** → menu «Keychain Access» → «Certificate Assistant» → «Request a Certificate From a Certificate Authority…». Enter your email and name, choose «Saved to disk». This gives you `CertificateSigningRequest.certSigningRequest`.
2. On [developer.apple.com → Certificates](https://developer.apple.com/account/resources/certificates/list) click «+», choose **Developer ID Application** (Profile Type **G2 Sub-CA**) and upload the file from step 1.
3. Download the certificate (`developerID_application.cer`) and double-click it. It goes into the keychain «Login», together with the private key from step 1.
4. Check: `security find-identity -v -p codesigning` shows `Developer ID Application: <Name> (<Team-ID>)`.
5. Export: In Keychain Access, under «My Certificates», expand the certificate (the private key must hang below it), right-click → «Export…» → format `.p12`, e.g. `~/Desktop/developer-id.p12`, and set a strong password.

The `.p12` file and its password are secrets: never in the repository or in chats. Delete the file after putting it into GitHub; the certificate stays in the keychain.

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

1. Bump the version.
2. Start the release (Actions → Release → Run workflow) and type the new version. Notarizing usually takes a few minutes.
3. Download the `.dmg` and install it. The app must start without a warning.
4. Check in the terminal:

```sh
spctl --assess --type execute -vv "/Applications/Ibis Tutor.app"
# expected: accepted, source=Notarized Developer ID
```

## Signing locally

- With the certificate in the keychain, `npm run dist` signs the app locally.
- Without a certificate, `npm run dist` stops with an error message instead of packing an unsigned app.
- The app is notarized only if the three `APPLE_API_*` variables are set; `APPLE_API_KEY` is the path to the `.p8` file.
- Without a certificate, `npm run dist:unsigned` packs the app with an ad hoc signature.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Certificate expires | Validity is 5 years | Create a new one as in step 1; replace `MAC_CERTS` and `MAC_CERTS_PASSWORD`. Notarized versions already shipped keep working. |
| Notarizing fails | Apple rejected the submission | The log of the release run shows the submission ID. `xcrun notarytool log <id> --key <p8> --key-id <KeyID> --issuer <IssuerID>` shows Apple's reason. |
| «cannot find valid Developer ID Application identity» | `MAC_CERTS` contains only the certificate, without the private key | In Keychain Access, export the certificate from «My Certificates», with the private key below it. |

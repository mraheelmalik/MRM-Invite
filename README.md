# MRM Invite

Create animated invitation cards, save them as `.mrm` files, share and open them on Android.

## Get the APK
Actions tab → latest **Build APK** run → download **MRM-Invite-apk**, unzip, install `app-debug.apk`.

## Updates without uninstalling
Before installing the first APK, add two repository secrets (Settings → Secrets and variables → Actions):
`KEYSTORE_BASE64` and `KEYSTORE_PASSWORD`. Keep a private backup of both; never commit them.

## Editor
Home screen with templates and saved drafts, ratio/resolution/frame rate choice, scrolling timeline, shapes, text,
photos, music, split and trim, gradients, keyframes with speed curves, presets and effects.

## File formats
- `.mrm`: finished invitation, opens to watch only. The format is scrambled, not encrypted.
- `.tmrm`: XML template, imported as a new editable draft.
- Video: MP4 or WebM, depending on the phone.

# Icon and splash generation (placeholder hook)

This is a generation hook only. It does not invent store artwork.

**Sources already in the repo (placeholders, 3-colour icon and 2-colour splash):**

- `resources/icon.png` (1024×1024)
- `resources/splash.png` (2732×2732)

**Config:** `assets.config.json` at the repo root (background `#050B15`, the navy already used in `capacitor.config.ts` and the existing placeholders).

**Command, when real art exists (do not treat the current placeholders as final store art):**

```bash
npx @capacitor/assets generate --assetPath resources \
  --iconBackgroundColor '#050B15' \
  --iconBackgroundColorDark '#050B15' \
  --splashBackgroundColor '#050B15' \
  --splashBackgroundColorDark '#050B15'
```

A real icon and splash still need a pass through the Impeccable design skill and the Owner's yes before they are used in a store listing. This hook was not run during Phase 2 prep, so native mipmaps and AppIcon sets were not regenerated.

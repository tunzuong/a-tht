# Vercel dependency-install fix

The previous `package-lock.json` referenced a private internal npm mirror:

`packages.applied-caas-gateway1.internal.api.openai.org`

Vercel cannot access that registry. The project now uses the public npm registry and a reproducible Node/npm version.

## Changes

- Replaced all private registry URLs in `package-lock.json` with `https://registry.npmjs.org/`.
- Changed `engines.node` from `>=20` to `20.x` so Vercel does not automatically move to a future major Node version.
- Added `packageManager: npm@10.9.4`.
- Added `.npmrc` with the public npm registry.
- Added `vercel.json` using `npm ci --no-audit --no-fund`.

## Deploy

1. Commit and push all changed files, including `package-lock.json`, `.npmrc`, and `vercel.json`.
2. In Vercel, open the project and choose **Redeploy**.
3. Disable **Use existing Build Cache** for the first corrected deployment, or use **Clear cache and redeploy**.

## Local verification

```bash
rm -rf node_modules .next
npm ci --no-audit --no-fund
npm run check
npm run build
```

The clean install, TypeScript check, and production build were validated successfully.

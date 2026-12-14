# Board UI components

Source copied from https://www.boardui.com through its public registry (`/r/<name>.json`), unchanged.
Only free components are used; Board UI describes these as MIT licensed. Its Pro components are a paid,
separately licensed product and none are included.

The files are TypeScript and import each other through the `@/` alias set in `electron.vite.config.mjs`.
They need Tailwind CSS v4; `theme/tailwind.css` loads it. The folder is left out of lint and formatting.

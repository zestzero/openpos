# Components

Keep reusable design primitives here. Shared React controls in `frontend/src/components/ui/` can be placed directly from Insert → Code.

## React preview stylesheet

`frontend/src/elyx/RenderRoot.tsx` uses the CSS generated from `frontend/src/app.css`; Elyx does not compile Tailwind. On a fresh checkout or after theme changes, run `pnpm build` from `frontend/`. If the filename of the CSS under `frontend/dist/assets/` changes, update its path in both `RenderRoot.tsx` and the root `elyx.json` (`files.include`). Do not commit `dist/`.

The preview root uses OpenPOS's Thai default. Geist is available from the existing frontend dependency, but the repo does not bundle a Thai face. If the renderer shows missing glyphs, add a licensed local Thai font (such as Noto Sans Thai) to the preview CSS and the project font includes.

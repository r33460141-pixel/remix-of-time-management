<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Backrooms lives on its own `/backrooms` route; pure campaign rules and AI are separate from Classic's simulation, so Classic remains unchanged.
- Backrooms uses shared voxel movement; the supplied lobby GLB and extracted collision data share one transform, with an optional collision callback leaving Classic unchanged. Other levels retain batched voxel architecture and semantic materials.
- Uploaded Backrooms player skins are skeleton-cloned per player and normalized once; rig poses provide movement when the source has no animation clips.
- Backrooms network coordinate validation derives its upper bound from the supplied map extent so player, monster and thrown-item packets cover the entire playable map.
- Dev-only `window.__backrooms` exposes `session`, `interact()`, `goToLevel(index)`, and `sim(seconds)`, a clamped `pitch` setter and `audio()` meter; `?level=37` deep-links in development and `[data-scene-ready]` marks the rendered canvas for repeatable checks.
- Game rules, maze generation and voxel physics live in plain TS (`src/game/maze.ts`, `rules.ts`, `sim.ts`) with no React/three imports, so they stay unit-testable; the R3F scene in `World.tsx` only draws and steps them.
- Run activity time, modal-pause accounting and measured round reports live in the store/stats module; held actions repeat in the player stepper rather than OS key repeat.
- Per-frame player state lives in refs; the tiny `useSyncExternalStore` store in `src/game/store.ts` holds only UI-level state.
- `noUncheckedIndexedAccess` is off: the game indexes fixed-size grids everywhere and the checks added noise only.
- Leaderboard is localStorage-only (no backend); a shared board would need Lovable Cloud.

- Portal socket offsets and Wordle scoring live in `rules.ts`; placement validation lives in `sim.ts`, so displayed geometry and gameplay share tested rules.
- `rooms.ts` lazily caches independently seeded chunks with matching doors; absolute voxel queries and world-space object IDs keep exploration nonrepeating and the original portal unique.
- Dev-only `window.__game` exposes body/look refs, game, getState/setState, startRound/openChest/answerSign/guessWord/insertEye/finishRound and fixed-step sim(seconds); `[data-scene-ready]` signals the first rendered frame.
- Scene resources are shared and retained across room unmounts; per-room voxel revisions update only changed instanced meshes, recomputing bounds for safe frustum culling.
- The game container is viewport-fixed and all overlay panels scroll within viewport bounds so windowed/fullscreen views retain the complete HUD.
- Movement integrates the ordinary-block 20 Hz Minecraft-style velocity recurrence fractionally in sim.ts, preserving smooth rendering and testable drag, acceleration, jump impulse and collision; marker speed boosts and no auto-step remain intentional game differences.
- Backrooms viewmodels clone the supplied animation rig and filter arm triangles by skin weights; yellow sleeves use the suit token and the supplied fists rig drives unarmed clips, keeping source models immutable.
- Backrooms typing targets suppress all game shortcuts; pointer-lock recovery and fullscreen transitions are coordinated in the game controller to preserve input after screen changes.
- Campaign escapes advance automatically through the host's level broadcast; the raised vent floor and parkour meshes share exported collision constants so visible paths remain playable.
- Backrooms SFX use one gesture-unlocked Web Audio bus with a limiter; simulation signals are rendered as effects without music.
- Backrooms loot props are deterministically created per barrel and revealed by shared opened IDs; analytic drop poses animate locally so no per-frame loot packets are needed.
- Backrooms ammunition separates reserve packs from the loaded magazine; pure reload rules advance in the simulation and render through supplied animation clips.

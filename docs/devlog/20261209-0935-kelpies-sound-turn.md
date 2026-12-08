- 20261209 @0935 — **Sound, kelpies, the turning paddock, the cog and the
  corner button** (Harry's list "for next version"; on `dev` for review, no
  ff, no cut). Built on `feature/kelpies`.
  - **Sound** follows Insignia exactly: recipes as data in
    `src/sound/sounds.ts`, Insignia's synth unchanged in `synth.ts`, the
    player in `sfx.ts`. It wakes on a capture-phase pointerdown or keydown,
    makes nothing before the first user gesture, suspends after 8 s of quiet
    and when the page is hidden, sets `audioSession.type = 'ambient'`, and has
    no compressor. Settings are one JSON value in TinyBase (`sound`), parsed
    field by field. A clear lands in the same batch as the claim that made it,
    so the claim note is held back and the whistle plays alone. Each half of a
    fence claims as it finishes, so the first half's note still plays (the
    drive allows one claim note before the whistle). `npm run sounds`
    (`tools/sounds/render.mjs`) bundles the real synth with esbuild, renders
    every sound through an OfflineAudioContext at full volume, writes WAVs to
    `shots/sounds/` and fails at a peak of 0.99. Peaks are 0.30 to 0.49.
  - **The fence look.** The engine now keeps a `fenced` layer (the boundary
    and every finished half) apart from claimed hay. The renderer draws fenced
    cells as the brown track with a rail wherever fence meets paddock and a
    post at alternate corners, so a new fence is the boundary fence. The
    kelpie is a cached sprite with two strides, 1.8 cells long and drawn
    0.62 cells ahead of each growing end. At 1.2 cells with no outline it
    read as a black dot on a phone; a pale halo pass under the silhouette
    fixed that on grass and on the track.
  - **The turn** (`rotateGame` in the engine; `turnFor`, `needsTurn` in
    `src/game/layout.ts`). Clockwise: cell (x, y) goes to (h-1-y, x), a point
    to (h-y, x), a velocity to (-vy, vx); anticlockwise is three of those. The
    direction comes from `screen.orientation.angle`: +90 means the phone
    turned anticlockwise, so the paddock turns anticlockwise with the glass.
    No change in angle (a desktop window resized) turns it clockwise.
    Playwright gives a mobile landscape viewport angle 90 and portrait 0, so
    the drive tries both directions and checks where the jumbuck lands. **Still
    to prove on a real phone**: that iOS Safari and Android Chrome report the
    angle the way the emulation does.
  - **The direction button** floats in the stage's bottom corner (60 px, 12 px
    in). `layoutFor` keeps that corner clear by fitting the paddock either
    above the button's row or beside its column, whichever gives bigger cells,
    and `bestField` deals the shape with the biggest cells around it. Touch is
    `(pointer: coarse)`: on touch the setting is the corner, on a desktop it is
    show or hide. Setting `controls` in TinyBase. Keep `--dir-size` and
    `--dir-margin` in `src/index.css` in step with `DIR_BUTTON_PX` and
    `DIR_MARGIN_PX`.
  - **Brand:** the footer bulb was the 2021 kit and the repo had no brand
    line. It now carries the 2026 light/dark pair (`20261208-one-yellow`).
    The game's own icons are its own mark, so the PWA set does not change.
  - Guides: `form-factor-adaptation`, `slider`, `switch`.
  - Verified: lint, 65 tests (bot clear rates unchanged: L1 100%, L2 92%,
    L3 75%), build, and the drive against `wrangler dev`: 86 checks, among
    them the button's corner and size, its distance from the paddock, hiding
    it, moving it left, the turn both ways mid-build, sound marks for each
    event, and a muted kind staying quiet.

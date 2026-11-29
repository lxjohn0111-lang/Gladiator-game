# CLAMOR: CrazyGames upload kit

| File | Portal field | Spec |
|---|---|---|
| `clamor-crazygames.zip` | Game files (HTML5) | `index.html` at the zip root, about 750 KB, relative paths only |
| `videos/clamor-landscape-1920x1080.mp4` | Landscape video | 1920×1080 (16:9), 18 s, H.264, no audio |
| `videos/clamor-portrait-1080x1620.mp4` | Portrait video | 1080×1620 (2:3), 18 s, H.264, no audio |
| `covers/cover-landscape-1920x1080.jpg` | Landscape cover | 1920×1080 (16:9) |
| `covers/cover-portrait-800x1200.jpg` | Portrait cover | 800×1200 (2:3) |
| `covers/cover-square-800x800.jpg` | Square cover | 800×800 (1:1) |
| `LISTING.md` | Description, controls, tags | Ready to paste |

The videos are real gameplay rendered by the game itself. There are no logo intros, black frames, letterbox bars or speed-ups; the slow motion is the game's own. Both videos are under the 20-second and 50 MB limits.

**Portal settings**
- Devices: desktop and mobile
- Orientation: landscape
- The game uses the CrazyGames SDK v3 for loading, gameplay events, ads, mute and saving
- Progress saves through the SDK data module (`SDK.data`), so logged-in players keep their progress across devices

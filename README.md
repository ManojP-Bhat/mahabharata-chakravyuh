# MAHABHARATA: THE CHAKRAVYUH
*The warrior's destiny lies beyond the battlefield.*

An early playable 3D prototype: a third-person action archery game set at Kurukshetra.
You play **Arjuna**, fighting with the Gandiva from his war chariot while **Krishna drives it** as your charioteer and guide. The other Pandavas fight beside you.
You break through the Kaurava **Chakravyuha** ring by ring to reach **Jayadratha** at its heart before sunset.

**Look & feel:** a cinematic, stylized 3D world. It has a lush valley with wind-swept grass and wildflowers, groves of trees, sandstone cliffs, and a waterfall that feeds a sacred lotus lake. You'll see golden sun shafts, floating motes, HDR bloom and filmic colour grading. The characters are sculpted, with rim lighting, saffron dhotis, angavastram sashes, crowns and jewellery.
(The Graphics setting "Low" turns post-processing off for slower PCs.)

## Play on your phone (recommended)
Open **https://manojp-bhat.github.io/mahabharata-chakravyuh/** in Chrome (Android) or Safari (iPhone), then turn the phone sideways.
- **Install it like an app:** in Chrome, tap ⋮ → **Add to Home screen**; in Safari, tap Share → **Add to Home Screen**. It then opens full-screen in landscape with its own icon.
- **Touch controls:**
  - **Steer the chariot:** the left joystick appears wherever your thumb lands, and Krishna drives where you point it. Push it fully forward to gallop.
  - **Look:** swipe the right side of the screen. This also works while you hold a fire button.
  - **Shoot:** hold the big bow button to draw and release to loose. A second bow button on the left lets you shoot while steering.
  - **Other actions:** SCOPE, CHARGE (a burst of speed that tramples enemies), SWERVE (dodge) and CROUCH (behind the rail). A golden button appears for Krishna's blessing, herbs and the training drum.
  - **Weapons:** the weapon row is at the bottom. Tap ☰ for the mission panel and ❚❚ to pause.
- Phones get tuned graphics automatically, and the phone vibrates on hits and kills.

## How to run
No installation needed.
- **Windows:** double-click **`Play Game.bat`**. It opens the game in its own full-screen window using Edge or Chrome.
- **Any OS:** open **`index.html`** in Chrome, Edge or Firefox.
- **Phone / tablet:** host the folder anywhere (any static web host or `python -m http.server`) and open it. Touch controls appear automatically.

Click inside the game window to capture the mouse. **Esc** pauses.

## Game modes
| Mode | What it is |
|---|---|
| **Story Campaign** | Mission 1: The Chakravyuha. Six stages with cinematics and Krishna's guidance. |
| **Training Arena** | All astras unlocked, target dummies, and a drum that summons sparring squads. |
| **Chakravyuha Survival** | Endless, escalating waves at the core of the wheel. |
| **Boss Battle** | Fight Jayadratha directly. |
| Battle Royale | Multiplayer architecture placeholder (coming soon). |

## Story stages
1. **Battlefield Preparation**: steer, gallop, swerve and charge the chariot; shoot target dummies from the deck; spar with two warriors; receive Krishna's blessing.
2. **Enter the Formation**: Krishna grants the **Agni Astra**. Breach the outer gate and silence the two war drums that summon reinforcements. Bhima holds the western flank.
3. **The Defensive Ring**: Krishna grants **Varuna** and **Vayu**. Bring down the watchtower archers, scatter the shield wall, and quench the burning barricade.
4. **The Inner Formation**: Krishna grants the **Sudarshana Chakra**. Defeat the three Kaurava Maharathis, who dodge aimed arrows.
5. **The Chakravyuha Core**: boss fight with Jayadratha. At 60% health he raises a divine shield and summons guardians. After you defeat them, Krishna veils the sun, the shield drops, and Jayadratha becomes enraged.
6. **Vishvarupa darshan & victory**: Krishna reveals his universal form to Arjuna, a towering radiant figure with many arms bearing the chakra, conch, mace and lotus, many faces, a turning cosmic mandala and a sky of stars. Arjuna bows with folded hands. Then a results screen shows score, accuracy, headshots, combo, time, a star rank (Partha, Dhananjaya or Savyasachi) and rewards.

The **sun timer** (30:00) is Arjuna's vow: if the sun sets before Jayadratha falls, the mission fails.

## Controls
| PC | Action | Mobile |
|---|---|---|
| W A S D | Steer the chariot (Krishna drives) | Left joystick |
| Mouse | Camera | Swipe right side |
| Right mouse | Aim (over-the-shoulder zoom) | ◎ button |
| Left mouse (hold, then release) | Draw the bow and loose (a full draw flies furthest) | ➶ button |
| Shift | Gallop (uses stamina) | » button, or push the joystick fully forward |
| Space | Charge: a burst of speed; the horses trample enemies | CHARGE |
| C | Crouch behind the rail (stealth) | CROUCH |
| Q | Swerve (dodge with brief invulnerability) | SWERVE |
| 1–5 / mouse wheel / R | Choose or cycle: Normal arrow, Agni, Varuna, Vayu, Sudarshana Chakra | ASTRA button, or tap a slot in the bottom row |
| E | Krishna's blessing, Sanjeevani herbs, training drum | golden button |
| Tab | Mission and ally task panel | ☰ |
| Esc | Pause | ❚❚ |

## Divine weapons
Arjuna carries **every astra from the start**, so you can switch whenever you like. Each element is visible on the arrow: flames burn at the tip of the Agni arrow, a water orb swirls on the Varuna arrow, and wind rings spin around the Vayu arrow, both on the bow and in flight. The Sudarshana Chakra spins beside Arjuna whenever it is selected.

- **Bana** (normal arrow): unlimited. Uses real projectile physics with drop. Headshots deal ×2.2 damage. Shields block it from the front.
- **Agni Astra** (fire): explodes into flame, sets enemies burning (damage over time) and leaves burning ground. 3 charges, which regenerate.
- **Varuna Astra** (water): a water wave that slows enemies, puts out fires and quenches the barricade. 3 charges.
- **Vayu Astra** (wind): a shockwave that throws enemies back, breaks shield guards, knocks archers off towers and deflects incoming arrows. 2 charges.
- **Sudarshana Chakra**: a spinning golden disc that seeks up to 7 enemies, slices through them, then returns to Arjuna's hand. 16-second cooldown.

## Enemies (Kauravas)
Infantry, Archers (keep their distance and telegraph their shots), Shield Warriors (block from the front), Formation Guards (spears),
Maharathi elites (fast and dodge aimed shots), and Jayadratha (the boss).
Their AI patrols in formation, raises a suspicion meter before spotting you, raises the alarm for nearby allies, surrounds you using attack slots,
lets only two attack you at once, and retreats when badly wounded.

## Allies
- **Krishna**: drives Arjuna's war chariot wherever you steer it. He gives guidance, warnings and blessings (full heal and astra refill every 45 s).
- **Bhima**: smashes the western flank of the outer ring.
- **Nakula & Sahadeva**: guard your flanks.
- **Yudhishthira**: holds the Pandava camp.

When an ally is "wounded" they kneel for a while, then rise again.

## Project structure
```
index.html          HUD and menu markup
css/style.css       mythology-inspired UI (gold, deep red, bronze)
js/three.min.js     Three.js r149 (MIT), the 3D engine
js/core.js          namespace, maths, noise, settings
js/audio.js         procedural sound (bow, astras, drums, conch, drone) + speech dialogue
js/effects.js       GPU particles, shockwaves, lights, decals, camera shake
js/post.js          bloom, sun shafts, filmic tonemapping, colour grading
js/valley.js        grass, flowers, forests, cliffs, waterfall, lake, light shafts
js/world.js         terrain, Chakravyuha rings, gates, camp, props, sky + dynamic weather
js/characters.js    procedural rigged characters + animation (aim/draw, roll, attack, death…)
js/units.js         Kaurava AI, Pandava allies, war drums, dummies, Jayadratha boss
js/weapons.js       modular arrow table (ARROWS), projectiles, astras, chakra, damage
js/player.js        Arjuna controller + third-person camera with collision
js/chariot.js       Krishna's chariot companion
js/missions.js      story, cinematics, objectives, modes, Krishna's reactive guidance
js/ui.js            HUD, minimap, compass, kill feed, results
js/input.js         keyboard/mouse (pointer lock) + touch controls
js/main.js          boot + main loop
```
**Extending:** add a new arrow type by adding an entry to `ARROWS` in `weapons.js`. Add an enemy type in `ETYPES` (`units.js`) with a look in `Chars.KAURAVA` (`characters.js`). Add a stage as a method in `missions.js`.

## Settings
Sensitivity, master and music volume, targeting assistance, spoken dialogue (uses your system's text-to-speech voices), invert Y, and graphics quality (Low turns off shadows and halves the particle count).

## Voices
All story dialogue is fully voiced with natural, human-sounding neural voices (Microsoft Azure neural TTS), one voice per character. Krishna is a calm Indian-English male voice, Arjuna an Indian male voice and the Narrator an Indian-English female storyteller. Jayadratha, Bhima and Yudhishthira each have their own voice. The recordings are in `voice/`. Turn them off under **Settings → Voiced dialogue**.

## Credits
All 3D models, textures, music and sound effects are generated procedurally in code; no third-party art is used. Dialogue voices were generated with Microsoft neural text-to-speech.
3D rendering uses [Three.js](https://threejs.org) (MIT licence, see `js/three.LICENSE.txt`).

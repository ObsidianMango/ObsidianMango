# Parker Destroy

A separate edition of Parkside Next, derived from the original game source. Play at https://obsidianmango.github.io/ObsidianMango/parkside-evolution/ . The original `/parkside-next/` is unchanged.

Includes 28 challenge levels (24 training lots plus Marine Park, Riverview Hospital, Church Street and Undici) plus unlockable Free Roam. The detailed fleet, Gold unlocks, upgrades, interiors, scratch-offs, casino games, demolition contracts, pedestrians, Hulk actions, weapons, webs and peer-to-peer multiplayer are retained.

## Wreck Rush

Pick a vehicle and an unlocked training lot or real location, then choose **Wreck Rush**. The vehicle gets temporary impact armor. Smash props, parked cars and buildings for 60 seconds of simulation time. A new target within four seconds adds 0.5× to the chain multiplier, up to 3×. The vehicle score multiplier also applies. The same target can only score once. The run banks automatically when the time expires or the lot is clear. Pause stops the clock. Restarting resets the entire attempt.

Rush records are separate for each lot and starting vehicle. Destruction medals earned during a rush still count toward normal unlocks. Free Roam and multiplayer keep their original rules. Select **Play** for the untimed game.

## Reading the route

- Tap the map or press **M** to switch between the vehicle view and an overview. The dashed line is a bearing to the objective. Watch for curbs and obstacles along the way.
- In Park, drive through each illuminated gate in sequence. An **R** means reverse through it. After the last gate the local map zooms in near the bay and shows the vehicle footprint, heading and time left to hold still. The semi has a separate trailer footprint.
- In Destroy and Wreck Rush, the white ring marks a nearby scoring target. A destroyed target drops off the map. Pause to see the whole lot.
- Selecting the 18-wheeler opens Church Street by default. Other lots remain available for demolition. The garage flags bays too small for the selected vehicle.

## Park or destroy

Every challenge level has separate parking and destruction medals. Existing parking ratings, cash, vehicle upgrades and unlocks remain in their original storage namespace. Either medal counts toward training progression and Free Roam unlocks.

Destruction medals use a fixed weighted list of buildings, props and parked vehicles: bronze at 25%, silver at 60%, gold at 90%. Buildings count once when 60% of their structural sections break. Furniture, floor slabs, pedestrians, debris and optional baskets do not inflate the destruction percentage. Targets score once per run. New medal tiers award $75 each; baskets retain their existing points and cash rewards. Select Park or Destroy during the run without restarting. After bronze, bank the destruction run or continue toward the next tier.

## This edition

- Fixed-step scheduling, wheel visibility/spin, panel damage and runtime measurement now have separate modules.
- Distant intact traffic reuses full authored fleet batches; hidden original hierarchies leave the active scene graph. Geometry is compiled once per model and reused across visited lots. Nearby and damaged cars retain their individual meshes.
- Reused destruction scratch collections and cached vehicle interpolation nodes reduce per-step allocations. Physical rubble and visual fragmentation retain their existing budgets.
- Gates sweep the actual physics-step path, including reverse parking, so fast crossings are not missed between samples.
- Removed the forced Gold-car velocity restoration after collisions. Detached vehicle parts collide with vehicles and physical rubble after their initial separation grace period.
- Remote motion blends between packets and snaps on teleport, mode/vehicle changes, reappearance and reconnect. Release and level-catalog mismatches are rejected.
- Weapon selection round-trips consistently through saves. Existing progress is copied on first use into an independent edition namespace.
- Modernized outdated level/fixture assertions; added wheel, replay, level-transition, storage, scheduling, gate and remote-motion regressions.

## Run and validate

Use Node 24. From this directory:

```sh
npm ci
npm test
npm run build
npm run validate
```

`npm run prepublish:check` runs all three in order. Tests use LinkeDOM for browser APIs and real Cannon physics; network tests use local WebRTC ICE/DTLS/SCTP connections. They do not measure mobile GPU performance. Reports are written to `test-results/automated.json`.

Serve the repository over HTTP to play locally. On `localhost` the existing `window.roadster.test` integration hooks are enabled; `window.roadster.getState()` exposes read-only timings, simulation counters, renderer counts and pool sizes.

## Release integrity

`tools/build-release.mjs` creates a content-addressed `releases/<hash>/` directory containing the complete runtime graph, CSS, vendor libraries, manifest and build identity. The root HTML points only to that release. Keep previous release directories so cached HTML still loads a compatible set of modules. `tools/validate-release.mjs` verifies every file hash and local import. `drive.html` redirects to the same launcher.

## Saved progress

`progress-storage.js` uses the prefix `parkside-evolution:v1:`. The first read of an absent edition key copies the corresponding legacy value. Later writes affect Evolution only. Original parking records, Gold unlocks, upgrades, economy and demolition progress remain untouched. Clear neither edition's storage as part of publishing. This is a one-time per-key copy, not ongoing cross-edition synchronization.

## Module responsibilities

| Area | Modules |
| --- | --- |
| Scheduling and measurements | `frame-loop.js`, `simulation-clock.js`, `runtime-metrics.js` |
| Vehicle visuals and handling | `vehicle-wheels.js`, `wheel-spin.js`, `vehicle-motion.js`, `vehicle-damage.js`, `bike-dynamics.js` |
| Level catalog and authored layouts | `level-catalog.js`, `parking-lots.js`, `real-marine-park.js`, `real-riverview.js`, `secret-city.js` |
| Physics/destruction | `city-broadphase.js`, `contact-tracking.js`, `crush-contact.js`, `destructible-environment.js`, `contents-debris.js`, `parked-traffic.js` |
| Scene batching | `traffic-lod.js`, `city-shells.js`, `secret-detail.js` |
| HUD, route beacons and tire tracks | `route-display.js`, `driving-effects.js` |
| Wreck Rush chains | `wreck-rush.js` |
| Parking and progression | `gate-crossing.js`, `run-scoring.js`, `destruction-loop.js`, `demolition-contracts.js` |
| Multiplayer | `multiplayer.js`, `multiplayer-visuals.js`, `duel-rules.js`, `local-peer.js`, `room-peer.js` |
| Save and release boundaries | `progress-storage.js`, `release.js`, `tools/build-release.mjs` |
| Integration, camera, input and game states | `drive.js`, with `xbox-controls.js` and UI modules |

See [ADDING-LEVELS.md](ADDING-LEVELS.md) for data-driven level creation and [ROADMAP.md](ROADMAP.md) for remaining work. See [VALIDATION.md](VALIDATION.md) for measured results and test limits.

## Cockpit seat and headrest clearance (October 2026)

`cockpit-seat.js` maintains persistent per-vehicle first-person eye offsets. **Adjust Seat** is visible while driving in first-person view, with Up, Down, Forward, Back, Reset and Done. Presets improve Santa Fe and New Yorker visibility; Nova, Impala and Monte Carlo defaults are unchanged. The Santa Fe/New Yorker driver's headrests are separate cosmetic geometry, visible from third-person and temporarily hidden only while seated in first person. All other models, destruction, wheels, and parking progress remain intact. The controls are responsive on small landscape screens. Tests: `cockpit-seat.mjs` and `cockpit-seat-integration.mjs`.

### Car-part handling and visual detail

On foot, approach detached car wreckage and use Interact (E / Xbox X / touch prompt) to pick it up. Use Fire (Space / RT / THROW) to toss it, or Interact again to drop it. Heavier pieces throw more slowly. Recently settled parked-car wreckage remains pickable within the existing 128-piece pool; resetting the level releases held pieces.

First-person hands and weapons use cached, merged detail meshes with recoil. Marine Park has repeating pavement materials and 107 instanced surface details in five batches, without extra physics bodies. Adaptive resolution can reach 1.25 device pixels per CSS pixel on mobile and 1.75 on desktop, lowering resolution under sustained load.

Parked-car wrecks now release up to 24 recognizable assemblies, including wheels, doors, bumpers, hoods, and engines. Detached pieces render independently of the wreck, retain their original panel thickness, and use converted physics rotations so held/thrown parts remain visible. First-person carrying also keeps parts below eye level in Hulk mode.

### Separate walkable interiors

Marine Park’s Marina Kitchen has dining tables, a bar, kitchen, bathroom, and 12 indoor occupants. The hospital buildings at Riverview have a lobby and two patient floors, each with four occupied rooms and staff. Walk up to an entrance on foot and use Interact. The elevator beside the hospital entrance opens a floor selector; the green mat on patient floors returns to the lobby, and the lobby mat exits. Approach an occupant to talk.

The reusable interior layout registry is in `interior-layouts.js`. Only one interior floor is built and rendered at a time; the exterior is hidden while indoors. Architecture/furniture are batched, people have no physics bodies, floor damage is kept separately, and leaving clears the active interior.

Indoor occupants now receive firearm, hammer, and grenade damage, can be snared by webs, and retain damage/down states per floor. Interior walls break in local sections, with breakable windows and ceiling/light panels as well as furniture. Shots respect walls in both camera views; breaking a wall section removes its collision. Floors, exits, and elevator controls remain usable. Indoor effects retain the 64-piece debris pool and add no rigid bodies.

Adaptive resolution now raises quality after roughly two seconds of sustained frame-time headroom (about 48 FPS or better). Brief dips reduce recovery progress instead of clearing it; sustained overload still lowers resolution quickly. A failed upward probe waits briefly before trying again to avoid repeated sharp/blurry switching.

Church Street adds a screenshot-inspired shopping district: four connected driveways, the ACME rear service lane, three route gates and a long delivery bay. The 18-Wheeler is available in the normal garage, with ten tractor tires, eight trailer tires and a physical fifth-wheel hinge. Delivery completion checks both tractor and trailer containment. Roadside utility poles use the existing collision/destruction system; a fallen pole cuts the district’s sign and lot lighting, and restarting restores power. Pavement markings share instanced batches, parked cars use the existing distance detail system, and wires add no physics bodies.

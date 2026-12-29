# SPEC: "Moonwell Remedies" (working title)

A portrait-mode, one-thumb arcade-idle game: harvest a field, brew tonics, serve a queue, collect coins, and spend them on helpers, machines and new fields.

The mechanics come from a screen recording of a mobile game ad. The name, characters and art here are original. Do not reuse the source game's name, logo, characters or assets.

**Legend:** [seen] = visible in the recording. [new] = a proposed value or rule; tune freely.

---

## 1. Core loop

Harvest herbs → cauldron brews tonics → carry tonics to counter → villagers pay → pick up coins → stand on a pad to unlock → repeat, faster.

## 2. Platform and controls

- Mobile portrait, playable in a browser. Recommended stack [new]: TypeScript + Three.js + Vite.
- Tilted top-down camera that follows the player. [seen]
- Floating joystick: appears where the thumb touches, hides on release. [seen]
- No action buttons. Everything triggers by walking into it. [seen]

## 3. World layout (top to bottom)

1. Forest border (decoration). [seen]
2. Fenced fields: main herb field in the center, pepper field left, garlic field right. [seen]
3. Work strip: cauldron with input rack and pickup pad; unlock pad beside it. [seen]
4. Stone path with arrow signs pointing to the side fields. [seen]
5. Sales counter, coin tray beside it, customer queue coming from below. [seen]

## 4. Systems

### 4.1 Harvesting
- The field is a grid of plants. Moving through it cuts plants in a radius around the player. [seen]
- Cut plants leave bare soil, so the player carves visible trails. [seen]
- Floating "+N" numbers and flying leaf bits on each swing; a ring shows the swing arc. [seen]
- Plants regrow after 12 s [new].

### 4.2 Cauldron
- Harvest goes to the input rack; a segmented bar above the cauldron shows the stock. [seen]
- Finished tonics stack beside it. [seen] Brew rate: 1 tonic per 0.5 s, 10 herbs each [new].
- Standing on the pickup pad moves tonics into a tall stack carried by the player. [seen]

### 4.3 Counter and customers
- Villagers queue in one line. A bubble shows how many tonics the front one wants (1–4). [seen]
- Faces above heads: unhappy while waiting, smiling after being served. [seen]
- A served villager walks off to the right. [seen]
- Delivering drops tonics into crates on the counter; coins burst onto the tray. [seen]
- A bouncing arrow guides first-time players from cauldron to counter. [seen]

### 4.4 Coins
- Walking onto the tray collects coins as a tall stack on the player's back. [seen]
- The HUD shows the coin total at top right, with a tonic count below it. [seen]
- Tonics and coins can be carried at the same time. [seen]

### 4.5 Unlock pads
- A pad shows an icon and a price. [seen]
- Standing on it drains coins in a stream and counts the price down. [seen]
- At zero, the item appears and the next pad is revealed. [seen]
- Partial payments are saved [new].

## 5. Progression

| Order | Unlock | Cost | Effect |
|---|---|---|---|
| 1 | Field hand | 100 [seen] | NPC harvests automatically [seen] |
| 2 | Harvester machine | 200 [seen] | Sweeps wide rows of the field [seen] |
| 3 | Pepper field gate | 300 [seen] | New crop [seen]; second cauldron and a red-tonic counter order [seen] |
| 4 | Garlic field | 500 [new] | Third crop and tonic |
| 5 | Porter | 750 [new] | Carries tonics to the counter |
| 6 | Cashier | 1000 [new] | Sends coins straight to the HUD |
| 7 | Upgrades | 150 × 1.6^level [new] | Speed, cut radius, carry limit, brew rate |

## 6. Economy [new]

- Tonic prices: green 8, red 15, garlic 25.
- Starting carry limit: 30 tonics. No limit on coins.
- Target times: first unlock under 60 s, pepper field by about 4 min.

## 7. Juice

- Items fly in arcs, one at a time, when picked up, delivered or paid.
- Carried stacks sway while moving.
- Pads glow and fill while occupied.
- Rising pitch on repeated pickups.

## 8. Build phases

Finish and playtest each phase before starting the next.

| Phase | Build | Done when |
|---|---|---|
| 1. Move | Scene, camera, joystick, placeholder shapes | Player moves smoothly on a phone and can't cross fences |
| 2. Harvest | Plant grid, cutting, regrowth, "+N" | A trail is carved and grows back; 60 fps |
| 3. Brew | Rack, cauldron, bar, carried stack | Herbs become tonics the player can carry |
| 4. Sell | Queue, orders, coins, HUD | The full loop earns coins |
| 5. Unlock | Pads, field hand | Paying 100 spawns a working helper |
| 6. Automate | Harvester, arrows, tutorial | Harvester clears rows unaided |
| 7. Expand | Pepper and garlic lines, porter, cashier, upgrades | Every table item is purchasable |
| 8. Polish | Juice, sound, save/load, art | Progress survives a reload |

## 9. Prompt for a coding agent

> Read SPEC.md. Build Phase 1 only. Keep all tunable numbers in one config file. When it meets the "Done when" test, stop and tell me how to try it.

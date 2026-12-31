# Moonwell Remedies

A portrait, one-thumb arcade-idle game: harvest herbs, brew tonics, serve villagers, and grow your shop.
Eight regions, each with nine crop fields, each with its own field hand and harvester. Built from [SPEC.md](SPEC.md) with TypeScript, Three.js and Vite. All art and sound are generated in code.

**Install:** open the live site on your phone, then use "Add to Home Screen".

```
npm install
npm run dev     # play locally
npm test        # auto-player checks the economy and that everything can be bought
npm run build
```

Tunable numbers and the map layout are in `src/config.ts`.

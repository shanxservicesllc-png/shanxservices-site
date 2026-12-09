# Third-party components

| Component | Version | License | Source | Shipped file |
|---|---|---|---|---|
| three.js | 0.170.0 (r170), pinned exactly in `package.json` | MIT, Copyright 2010-2024 three.js authors | npm package `three@0.170.0` | `vendor/three.module.min.js`, license in `vendor/three.LICENSE.txt` |

Nothing else is bundled. three.js addons are not used: bloom, tube framing and post-processing are original code in `src/fx/bloom.js` and `src/orb/ringMath.js`.
The plasma shader uses original hash-based value noise, not the Ashima/Gustavson simplex snippet.
At runtime the game makes no network requests; three.js loads from the relative path `./vendor/three.module.min.js` through an import map.

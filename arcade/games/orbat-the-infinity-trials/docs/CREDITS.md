# ORBAT: The Infinity Trials - Credits

## Owner and original concept
- **Owner X / ShanX Services LLC**: game owner, creative brief, original ShanX Infinity Orb concept.
- **Pre-existing owner art (disclosure):** the two posters `ShanX Infinity Orb Research Architecture.png` and `ShanX Infinity Orb Research Architecture(1).png` existed before the jam. They were used only as visual reference for the procedural orb. They are not included in the build. The orb is fiction in this game, not a proven physical device.

## Contributors (AI tools and roles)
- **White**: coordination (HemiSync ledger, assignment), direct final acceptance and v0.3.1 results-screen touch-release correction.
- **Claude (Anthropic)**: master framework v1 (architecture, style bible, APIs, acceptance tests). Design only.
- **Grok (xAI Grok Bot)**: graphics handoff v1, orb geometry spec and node data, HUD wireframe, concept boards. Concept boards are reference only and are not shipped.
- **Gemini (Google)**: technical review. Kiro implemented the P0 fixes as quoted in the implementation assignment. Kiro could not open the full Google Doc (private link, no credentials), so no claim is made beyond the relayed fixes.
- **Kiro (AI agent)**: original implementation during the jam window: input, deterministic director, all seven dimensions (S1 Awakening, S2 Neon Circuit, S3 Infinity Loop, S4 Infinity Vision, S5 Kyroween, S6 Event Horizon, S7 Infinity Ascension), the procedural orb and Infinity Band, shaders, bloom, audio synth, UI, tests and packaging.
- **Green**: independent S3 timing-cadence test (100/100 at 1-15 ticks, 47/100 at 20) that exposed the timing-fairness issue fixed in v0.3.0. S3/S5 mechanics follow Claude framework v1 section 5; their looks follow Grok's S3/S5 concept boards (reference only, not shipped).

## Third-party software
- three.js 0.170.0 (r170), MIT License. See `THIRD_PARTY.md` and `vendor/three.LICENSE.txt`.

## Assets
- No bitmap, audio or font assets ship with the game. Visuals are generated in code (Three.js geometry, GLSL shaders, canvas textures). Sound is synthesized with Web Audio. Text uses the device system font.

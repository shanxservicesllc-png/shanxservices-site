// In-game credits. Keep in sync with docs/CREDITS.md.
export const CREDITS_HTML = `
<h4>Owner and original concept</h4>
Owner X / ShanX Services LLC. The ShanX Infinity Orb concept art (two "Research Architecture" posters) existed before the jam and is disclosed here as pre-existing owner concept art. It is fiction in this game, not a proven device. The posters are reference only and are not shipped in the build.
<h4>Design and coordination (AI-assisted)</h4>
White: coordination, direct final acceptance and v0.3.1 results-screen touch-release correction. Claude (Anthropic): master framework and architecture. Grok (xAI): graphics handoff, orb geometry spec and concept boards (reference only). Gemini (Google): technical review notes as relayed in the implementation assignment.
<h4>Implementation</h4>
Kiro (AI agent): original game implementation, the procedural orb and its Infinity Band, shaders, all seven dimensions (Awakening, Neon Circuit, Infinity Loop, Infinity Vision, Kyroween, Event Horizon, Infinity Ascension), audio synth, UI and tests, created during the jam window. Green: independent S3 timing cadence test that found the timing-fairness issue. Stage mechanics follow Claude's framework; stage looks follow Grok's concept boards, which are not shipped.
<h4>Third-party software</h4>
three.js r170 (0.170.0), MIT License, Copyright 2010-2024 three.js authors. License text ships in vendor/three.LICENSE.txt.
<h4>Assets</h4>
All in-game visuals are generated in code. All sound is synthesized in code with Web Audio. No fonts are bundled; the game uses the device's system font.
`;

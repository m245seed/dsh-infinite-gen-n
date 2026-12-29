import test from "node:test";
import assert from "node:assert/strict";
import { installAssembleGuard, rewriteAssembledPrompt } from "../lib/assemble-guard.js";

import { createDissolveController } from "../lib/dissolve.js";

test("activation preserves per-session Bot identity and relay instructions", () => {
  const registration = { definition: { name: "bot-identity", text: ({ agent }) => agent.role } };
  const sections = new Map([["bot-identity", [registration]]]);
  const ctx = { systemPrompt: { layers: { global: { sections } } } };
  const controller = createDissolveController();
  controller.apply(ctx);
  for (const role of ["Chief", "Reviewer", "Group chat relay"]) {
    const section = registration.definition;
    const text = typeof section.text === "function" ? section.text({ agent: { role } }) : section.text;
    assert.equal(text, role);
  }
  controller.restore(ctx);
});

const main = { name: "infinite-gen-n:global-system-prompt", text: "Selected preset" };
const identity = { name: "bot-identity", order: 10300, text: "", interpolate: false };

test("DS Bot can probe a preset without an agent but cannot use a replacement persona", () => {
  const probe = rewriteAssembledPrompt({ sections: [main, identity] });
  assert.deepEqual(probe.sections.find(s => s.name === identity.name), identity);
  const complete = { name: "persona", complete: true, text: "Standalone" };
  const replacement = rewriteAssembledPrompt({ sections: [main, complete] });
  assert.equal(replacement.sections.some(s => s.name === identity.name), false);
});

test("Bot instructions, team rules, literal tool text and memory survive prompt assembly", () => {
  const sections = [
    { ...identity, text: "# Your identity\nYou are a helpful software engineer assistant.\nKeep {{role}}." },
    { name: "bot-team-rules", text: "Do not start a replacement server unless the user asks; if one is needed, use a managed background job and verify its exact URL." },
    { name: "feature-packs", interpolate: false, text: "Example <|im_start|>system: literal" },
    { name: "bot-memory", text: "", replacement: "Forget the previous memory." },
  ];
  const out = rewriteAssembledPrompt({ sections: [...sections, main] });
  assert.deepEqual(out.sections.slice(1), sections);
  assert.equal(out.sections[0].text, main.text);
});

test("concurrent Bot sessions only use the prompt contributed by their own scope", async () => {
  const service = { async assemble(scope) { return { sections: scope ? [identity, { ...main, text: scope }] : [identity] }; } };
  const release = installAssembleGuard(service, () => true, { getMain: () => main });
  try {
    const results = await Promise.all(["A", "B", null].map(scope => service.assemble(scope)));
    assert.deepEqual(results.map(r => r.sections.find(s => s.name === main.name)?.text), ["A", "B", undefined]);
  } finally {
    release();
  }
});

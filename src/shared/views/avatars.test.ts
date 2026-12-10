// avatars.test.ts – The gallery avatars are safe, small SVGs with their own ids.
import { test } from "node:test";
import assert from "node:assert/strict";

test("every gallery avatar is a safe, small SVG with its own id", async () => {
  const { AVATAR_GALLERY, DEFAULT_AVATAR, avatarUrl } = await import("./avatars.ts");
  const { safeSvg } = await import("../../main/domain/svg.ts");
  const all = AVATAR_GALLERY.flatMap((g) => g.avatars);
  assert.ok(all.length >= 12);
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  for (const a of all) {
    assert.equal(safeSvg(a.svg), a.svg, a.id + " must pass the SVG check unchanged");
    assert.ok(a.svg.length < 12_000, a.id + " is too big");
  }
  assert.equal(DEFAULT_AVATAR, avatarUrl(all[0].svg));
});

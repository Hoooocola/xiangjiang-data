import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const out = resolve(process.argv[2]);
const url = pathToFileURL(resolve(out, "preview", "index.html")).href;
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({
    viewport: { width: 1512, height: 860 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 220));
  });
  p.setDefaultTimeout(15000);
  const wait = () => p.waitForFunction(() => document.documentElement.dataset.buildings === "ready");
  const click = (s) => p.locator(s).first().click();
  const act = async (k) =>
    click(((await p.locator("dialog").isVisible()) ? "dialog " : "") + '[data-action="' + k + '"]:visible');
  const pressed = () =>
    p.locator(".hill[aria-pressed=true]").evaluateAll((els) => els.map((e) => e.dataset.id).sort());
  const snap = (name) => p.screenshot({ path: resolve(out, "after", name + ".png") });
  const where = () => p.locator("#where").innerText();
  const position = () => p.locator("[data-id=yuelu]").evaluate((el) => [el.style.left, el.style.top]);
  await p.goto(url);
  await wait();
  await click("#theme");
  await act("pick");
  await act("pick-yuelu");
  assert.equal(await where(), "岳麓山");
  assert.deepEqual(await pressed(), ["yuelu"]);
  await snap("09-linked");
  await click('.hill[data-id="gu"] b');
  assert.equal(await where(), "谷山");
  await act("compare");
  await act("pick-eyang");
  await act("done");
  assert.deepEqual(await pressed(), ["eyang", "gu"]);
  await snap("10-compare");
  await click('.hill[data-id="yuelu"] b');
  assert.equal((await pressed()).length, 3);
  await act("remove-yuelu");
  await act("compareInfo");
  assert.match(await p.locator("#body").innerText(), /谷山/);
  await p.keyboard.press("Escape");
  await act("clear");
  assert.deepEqual(await pressed(), []);
  const input = p.locator("textarea");
  await input.fill("岳麓山和谷山");
  assert.deepEqual(await pressed(), ["gu", "yuelu"]);
  await input.press("Shift+Enter");
  await input.press("3");
  assert.equal(await p.locator("html").getAttribute("data-screen"), "1");
  assert((await input.boundingBox()).height > 35);
  await input.dispatchEvent("keydown", { isComposing: true, key: "Enter" });
  assert.equal(await p.locator("dialog").isVisible(), false);
  await act("clear");
  await input.fill("探索岳麓山");
  await input.press("Enter");
  assert(await p.locator("dialog").isVisible());
  await p.keyboard.press("Escape");
  const start = await position();
  await p.mouse.move(198, 413);
  await p.mouse.down();
  await p.mouse.move(310, 482, { steps: 10 });
  await p.mouse.up();
  const moved = await position();
  assert.notDeepEqual(moved, start);
  await p.waitForTimeout(240);
  assert.deepEqual(await position(), moved);
  await act("range");
  await act("hillyuelu");
  await click(".loc button");
  assert.deepEqual(await position(), moved);
  await act("reset");
  assert.deepEqual(await position(), start);
  await act("layers");
  await act("togglebuildings");
  await p.keyboard.press("Escape");
  await snap("11-no-buildings");
  await act("layers");
  await act("togglebuildings");
  await p.keyboard.press("Escape");
  const counts = {};
  for (const k of [
    "shutang",
    "matan",
    "gu",
    "eyang",
    "xiufeng",
    "yuelu",
    "fenghuang",
    "tianma",
    "shifeng",
    "dawang",
    "zhao",
  ]) {
    await act("range");
    await act("hill" + k);
    counts[k] = Number(await p.locator("#map").getAttribute("data-count"));
    if (k === "yuelu") {
      const map = p.locator("#map");
      for (let i = 0; i < 24; i++) {
        const x = 840 + Math.floor(i / 4) * 47,
          y = 170 + (i % 4) * 26;
        await p.mouse.move(x, y);
        await p.waitForTimeout(145);
        if (Number(await map.getAttribute("data-hover")) > 0) {
          await p.mouse.click(x, y);
          await p.waitForTimeout(80);
          if (Number(await map.getAttribute("data-chosen")) > 0) break;
        }
      }
      assert(Number(await map.getAttribute("data-chosen")) > 0);
      await snap("12-selected-building");
      await click("#theme");
      await snap("13-local-night");
      await click("#theme");
    }
    await click(".loc button");
  }
  await p.reload();
  await wait();
  await click("#question .send");
  await click('#bottom [data-go="3"]');
  await click('[data-point="0"]');
  assert.equal(await p.locator(".poi.chosen").getAttribute("data-id"), "0");
  await act("hide");
  await click('.poi[data-id="2"]');
  assert.equal(await p.locator('[data-point="2"]').getAttribute("aria-pressed"), "true");
  await act("hide");
  await act("ask1");
  await p.keyboard.press("Escape");
  await click("#sidehead [data-action=future]");
  await act("large");
  await act("now");
  assert.equal(await p.locator(".poi:visible").count(), 0);
  await act("futureView");
  assert.equal(await p.locator(".poi:visible").count(), 5);
  await act("refresh");
  assert.equal(await p.locator("#total").innerText(), "289");
  await p.keyboard.press("1");
  for (const w of [1440, 1024, 820, 768, 390, 320]) {
    await p.setViewportSize({ width: w, height: w > 800 ? 900 : 780 });
    const dims = await p.evaluate(() =>
      ["body", "header", "#home", "#question", ".suggest"].map((s) => {
        const el = document.querySelector(s);
        return [s, el.clientWidth, el.scrollWidth];
      }),
    );
    for (const [selector, client, scroll] of dims)
      assert(scroll <= client + 1, JSON.stringify([w, selector, client, scroll]));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("[data-action=pick]").tap();
  await p.locator("[data-action=pick-gu]").tap();
  assert.equal(await where(), "谷山");
  await p.locator("[data-action=sample]").tap();
  await p.locator('#bottom [data-go="3"]').tap();
  await p.locator("#sidehead [data-action=future]").tap();
  await act("large");
  assert.equal(await p.locator("#total").innerText(), "503");
  await act("save");
  await act("load");
  await click("#theme");
  await p.keyboard.press("Escape");
  console.log(counts, errors);
  assert.deepEqual(errors, []);
  fs.writeFileSync(resolve(out, "coverage.json"), JSON.stringify(counts, null, 2));
} finally {
  await b.close();
}

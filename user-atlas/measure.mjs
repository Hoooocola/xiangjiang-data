import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const mode = process.argv[2],
  dir = resolve(process.argv[3], mode),
  entry = resolve(process.argv[4], "index.html");
fs.mkdirSync(dir, { recursive: true });
(async () => {
  let b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  try {
    const p = await b.newPage({
      viewport: { width: 1512, height: 860 },
      deviceScaleFactor: 1,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 280));
    });
    p.setDefaultTimeout(14000);
    await p.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      window.stat = { draw: 0, tri: 0, inst: 0 };
      const s = window.stat;
      for (const k of [
        "clear",
        "drawArrays",
        "drawElements",
        "drawElementsInstanced",
        "drawArraysInstanced",
      ]) {
        const fn = gl[k];
        gl[k] = function (...a) {
          if (k === "clear") {
            s.draw = 0;
            s.tri = 0;
            s.inst = 0;
          } else {
            const n = k.includes("Instanced") ? a.at(-1) : 1;
            s.draw++;
            if (n > 1) s.inst += n;
            if (a[0] === 4) s.tri += (n * (k.includes("Elements") ? a[1] : a[2])) / 3;
          }
          return fn.apply(this, a);
        };
      }
    });
    let result = {};
    const click = (s) => p.locator(s).first().click();
    const ready = async () => {
      await p.waitForFunction(() => document.documentElement.dataset.ready === "1");
      if (mode !== "before")
        await p.waitForFunction(() => document.documentElement.dataset.buildings === "ready", null, {
          timeout: 40000,
        });
    };
    const snap = async (name) => {
      await p.waitForTimeout(300);
      await p.screenshot({ path: dir + "/" + name + ".png" });
      result[name] = await p.evaluate(() => ({
        ...stat,
        hills: document.querySelectorAll(".hill").length,
        build: document.querySelector("#map").dataset.count,
      }));
    };
    await p.goto(pathToFileURL(entry).href);
    await ready();
    await snap("02-night");
    await click("#theme");
    await snap("01-day");
    await click('#question [aria-label="研究问题"]');
    await snap("06-focus");
    await p.keyboard.press("Tab");
    await click('[data-action="range"]');
    await click('dialog [data-action="hillyuelu"]');
    await p.locator(".summit").waitFor();
    await snap("07-selection");
    await click("[data-action=plus]");
    await snap("04-edge");
    await click(".loc button");
    await ready();
    for (let i = 0; i < 3; i++) await click("[data-action=plus]");
    await snap("03-city");
    for (let i = 0; i < 4; i++) await click("[data-action=plus]");
    await snap("05-river");
    await click("[data-action=reset]");
    await p.mouse.move(300, 640);
    await p.mouse.down();
    await p.mouse.move(391, 625, { steps: 9 });
    await p.mouse.up();
    await click("[data-action=reset]");
    for (let width of [820, 390]) {
      await p.setViewportSize({ width, height: width === 820 ? 1024 : 844 });
      await snap("08-" + width);
    }
    await p.setViewportSize({ width: 1512, height: 860 });
    result.bench = [];
    for (let i = 0; i < 3; i++) {
      await p.reload();
      await ready();
      result.bench.push(
        await p.evaluate(async () => {
          const next = () => new Promise((r) => requestAnimationFrame(r)),
            map = document.querySelector("canvas"),
            gl = map.getContext("webgl2");
          await next();
          const ready = performance.now();
          const v = gl.getExtension("WEBGL_debug_renderer_info"),
            pixels = new Uint8Array(4),
            times = [];
          for (let i = 0; i < 14; i++) {
            let t = performance.now();
            document.querySelector(i % 2 ? "[data-action=minus]" : "[data-action=plus]").click();
            gl.readPixels(10, 10, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            times.push(Math.round(performance.now() - t));
            await next();
          }
          return {
            ready: Math.round(ready),
            ms: times.slice(2).sort((a, b) => a - b)[6],
            gpu: v ? gl.getParameter(v.UNMASKED_RENDERER_WEBGL) : "",
            heap: Math.round(performance.memory.usedJSHeapSize / 1048576),
          };
        }),
      );
    }
    result.errors = errors;
    fs.writeFileSync(dir + "/metrics.json", JSON.stringify(result, null, 2));
    console.log(result["01-day"], result.bench, errors);
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

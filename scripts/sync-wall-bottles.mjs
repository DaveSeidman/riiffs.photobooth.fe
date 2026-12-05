import { readFile, writeFile } from "node:fs/promises";

const booth = new URL("../", import.meta.url);
const wall = new URL("../../../lunar-tracking/", import.meta.url);
const paths = [
  ["public/models/products/product-01.glb", "public/models/lunar-pulse.glb"],
  ["public/models/products/product-02.glb", "public/models/lunar-blush.glb"],
  ["src/experience/bottle-lettering.js", "src/glass/bottle-lettering.js"],
];
const check = process.argv.includes("--check");
let different = false;
for (const [source, destination] of paths) {
  const expected = await readFile(new URL(source, wall));
  const target = new URL(destination, booth);
  const current = await readFile(target).catch(error => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (current?.equals(expected)) continue;
  different = true;
  if (!check) await writeFile(target, expected);
  console.log(`${check ? "Out of sync" : "Updated"}: ${destination}`);
}
if (check && different) process.exitCode = 1;
if (!different) console.log("Pulse, Blush, and bottle lettering match the wall repo.");

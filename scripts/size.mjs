// Fails when the first load grows past the agreed budget.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const KB = 1024;
const files = readdirSync("dist/assets").map((name) => {
  const bytes = readFileSync(`dist/assets/${name}`);
  return { name, size: name.endsWith(".woff2") ? bytes.length : gzipSync(bytes).length };
});
const sum = (list) => list.reduce((total, file) => total + file.size, 0);
const script = sum(files.filter(({ name }) => name.endsWith(".js")));
const all = sum(files) + gzipSync(readFileSync("dist/index.html")).length;
console.log(
  `JavaScript ${(script / KB).toFixed(1)} KB of 100. First load ${(all / KB).toFixed(1)} KB of 250.`,
);
if (script > 100 * KB || all > 250 * KB) process.exit(1);

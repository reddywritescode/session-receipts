import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

async function walk(path) {
  const details = await stat(path);
  if (details.isFile()) return [path];
  const files = [];
  for (const entry of await readdir(path)) files.push(...await walk(join(path, entry)));
  return files;
}

const checkable = [
  ...(await walk("bin")),
  ...(await walk("src")).filter((file) => file.endsWith(".mjs")),
  ...(await walk("scripts")),
  ...(await walk("tests")),
  ...(await walk("launch-assets/product-hunt")).filter((file) => file.endsWith(".mjs"))
].filter((file) => file.endsWith(".mjs"));

for (const file of checkable) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr);
    process.exit(result.status ?? 1);
  }
}

console.log("typecheck ok");

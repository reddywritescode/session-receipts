import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const roots = ["bin", "src", "client", "parsers-pkg", "scripts", "tests", "launch-assets/product-hunt"];
const required = [
  "README.md",
  "LICENSE",
  "CHANGELOG.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  "DECISIONS.md",
  ".env.example",
  ".github/workflows/ci.yml",
  ".github/workflows/release.yml",
  ".github/ISSUE_TEMPLATE/bug_report.md",
  ".github/ISSUE_TEMPLATE/feature_request.md",
  "docs/index.html",
  "launch-assets/product-hunt/generate_assets.mjs",
  "launch-assets/product-hunt/gallery-1.svg",
  "launch-assets/product-hunt/gallery-2.svg",
  "launch-assets/product-hunt/gallery-3.svg",
  "launch-assets/product-hunt/gallery-4.svg",
  "launch-assets/product-hunt/gallery-5.svg",
  "launch-assets/product-hunt/thumbnail.svg"
];

async function walk(path) {
  const details = await stat(path);
  if (details.isFile()) return [path];
  const files = [];
  for (const entry of await readdir(path)) files.push(...await walk(join(path, entry)));
  return files;
}

const missing = [];
for (const file of required) {
  try {
    await stat(file);
  } catch {
    missing.push(file);
  }
}
if (missing.length > 0) {
  console.error(`missing required files: ${missing.join(", ")}`);
  process.exit(1);
}

const files = [];
for (const root of roots) files.push(...await walk(root));
for (const file of files) {
  const text = await readFile(file, "utf8");
  const markerPattern = new RegExp(String.raw`\b(TO` + String.raw`DO|FIX` + String.raw`ME)\b`);
  if (markerPattern.test(text)) {
    console.error(`forbidden marker in ${file}`);
    process.exit(1);
  }
}

const litmus = (await readdir("examples/litmus")).filter((name) => name.endsWith(".jsonl"));
if (litmus.length < 25) {
  console.error(`expected 25 litmus fixtures, found ${litmus.length}`);
  process.exit(1);
}

console.log("lint ok");

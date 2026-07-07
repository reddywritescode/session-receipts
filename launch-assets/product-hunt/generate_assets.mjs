import { writeFile } from "node:fs/promises";

const frames = [
  ["gallery-1.svg", "Session Receipts", "Your agents did 40 things last night. Here's the receipt."],
  ["gallery-2.svg", "Morning digest", "12 sessions · 3 repos · $14.20 · highlights and flags."],
  ["gallery-3.svg", "Decision search", "Find why the team chose Redis, Drizzle, or a rollout plan."],
  ["gallery-4.svg", "Cost rollups", "Costs by repo, user, and day without a hosted SaaS layer."],
  ["gallery-5.svg", "Team wedge", "Self-hosted receipts, not solo-only usage monitoring."],
  ["thumbnail.svg", "Session Receipts", "Team-readable receipts for agents."]
];

function svg(title, subtitle) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#f7faf9"/>
  <rect x="120" y="120" width="1360" height="660" rx="24" fill="#ffffff" stroke="#b8c8c2" stroke-width="4"/>
  <text x="180" y="290" font-family="Inter, Arial, sans-serif" font-size="92" font-weight="700" fill="#1f2933">${title}</text>
  <text x="180" y="410" font-family="Inter, Arial, sans-serif" font-size="42" fill="#326273">${subtitle}</text>
  <text x="180" y="610" font-family="ui-monospace, monospace" font-size="34" fill="#52645d">dana · api-server · claude · 22m · $0.84</text>
  <text x="180" y="680" font-family="ui-monospace, monospace" font-size="30" fill="#52645d">decision: Redis-backed store over in-memory</text>
</svg>
`;
}

for (const [name, title, subtitle] of frames) {
  await writeFile(new URL(name, import.meta.url), svg(title, subtitle));
}

console.log("product hunt assets generated");

import { renderRichText } from "/shared/js/ui/infoDrawer.js?v=3";

const PARTS = [
  { key: "what", label: "What it is" },
  { key: "why", label: "Why it is needed" },
  { key: "how", label: "How it works" },
  { key: "tradeoff", label: "Trade-off" }
];

export function renderExplainPanel({ container, explain, concepts, open = false }) {
  container.innerHTML = "";

  const details = document.createElement("details");
  details.className = "explain-details";
  if (open) details.open = true;

  const summary = document.createElement("summary");
  summary.className = "explain-summary";
  summary.textContent = "Full explanation (What, Why, How, Trade-off)";
  details.appendChild(summary);

  const list = document.createElement("div");
  list.className = "explain-parts";

  for (const part of PARTS) {
    const block = document.createElement("div");
    block.className = "explain-part";

    const label = document.createElement("div");
    label.className = "explain-part-label";
    label.textContent = part.label;

    const text = document.createElement("p");
    text.className = "explain-part-text";
    text.appendChild(renderRichText(explain[part.key] || "", concepts, { buttonChip: true }));

    block.appendChild(label);
    block.appendChild(text);
    list.appendChild(block);
  }

  details.appendChild(list);
  container.appendChild(details);
}

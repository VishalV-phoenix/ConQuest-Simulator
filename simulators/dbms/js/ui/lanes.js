const TXN_META = {
  T1: { badgeClass: "txn-badge-t1", label: "T1" },
  T2: { badgeClass: "txn-badge-t2", label: "T2" },
  T3: { badgeClass: "txn-badge-t3", label: "T3" }
};

/**
 * Renders vertical transaction lanes (time flowing downward).
 * Reused across Labs 2, 3, and 4. Color is always paired with transaction text label.
 */
export function renderLanes(container, { actors = ["T1", "T2"], frames = [], currentIndex = 0 } = {}) {
  container.innerHTML = "";

  const visibleFrames = frames.filter((f) => f.actor && f.actor !== "SYS");
  const currentFrame = frames[currentIndex];

  const wrap = document.createElement("div");
  wrap.className = "lanes-grid";
  wrap.style.setProperty("--lane-count", String(actors.length));

  const headerRow = document.createElement("div");
  headerRow.className = "lanes-header-row";
  for (const actor of actors) {
    const meta = TXN_META[actor] || { badgeClass: "txn-badge-t1", label: actor };
    const colHead = document.createElement("div");
    colHead.className = "lane-head";
    const badge = document.createElement("span");
    badge.className = `txn-badge ${meta.badgeClass}`;
    badge.textContent = meta.label;
    colHead.appendChild(badge);
    if (currentFrame?.aborted?.includes(actor)) {
      const st = document.createElement("span");
      st.className = "lane-head-tag is-aborted";
      st.textContent = "Aborted";
      colHead.appendChild(st);
    } else if (currentFrame?.committed?.includes(actor)) {
      const st = document.createElement("span");
      st.className = "lane-head-tag is-committed";
      st.textContent = "Committed";
      colHead.appendChild(st);
    }
    headerRow.appendChild(colHead);
  }
  wrap.appendChild(headerRow);

  const body = document.createElement("div");
  body.className = "lanes-body";

  for (const f of visibleFrames) {
    const isPast = f.step < currentIndex;
    const isCurrent = f.step === currentIndex;
    const isFuture = f.step > currentIndex;

    if (isFuture && (f.status === "aborted" || String(f.op).startsWith("restart("))) {
      continue;
    }

    const row = document.createElement("div");
    row.className = "lane-row";

    if (isCurrent) row.classList.add("is-current");
    else if (isPast) row.classList.add("is-past");
    else if (isFuture) row.classList.add("is-future");

    for (const actor of actors) {
      const cell = document.createElement("div");
      cell.className = "lane-cell";
      if (f.actor === actor) {
        const chip = document.createElement("div");
        const meta = TXN_META[actor] || { badgeClass: "txn-badge-t1", label: actor };
        chip.className = `lane-op ${meta.badgeClass}${isFuture ? "" : ` is-${f.status}`}`;

        const opText = document.createElement("span");
        opText.className = "lane-op-text";
        opText.textContent = `${actor}: ${f.op}`;
        chip.appendChild(opText);

        if (!isFuture) {
          if (f.status === "blocked") {
            const tag = document.createElement("span");
            tag.className = "lane-status-tag is-warn";
            tag.textContent = "WAIT";
            chip.appendChild(tag);
          } else if (f.status === "aborted" || f.status === "rejected") {
            const tag = document.createElement("span");
            tag.className = "lane-status-tag is-error";
            tag.textContent = f.status === "rejected" ? "REJECTED" : "ABORT";
            chip.appendChild(tag);
          }
        }
        cell.appendChild(chip);
      }
      row.appendChild(cell);
    }
    body.appendChild(row);
  }

  wrap.appendChild(body);
  container.appendChild(wrap);
}

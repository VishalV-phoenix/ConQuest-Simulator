export function renderAccountCards(container, frame, { prevFrame = null, showDisk = false } = {}) {
  container.innerHTML = "";
  const accounts = Object.keys(frame?.data || {});

  const grid = document.createElement("div");
  grid.className = "account-cards-grid";

  for (const key of accounts) {
    const memVal = frame.data[key];
    const diskVal = frame.diskData ? frame.diskData[key] : memVal;
    const prevMem = prevFrame?.data?.[key];
    const changed = prevMem !== undefined && prevMem !== memVal;

    const card = document.createElement("div");
    card.className = `account-card${changed ? " is-changed" : ""}`;

    const name = document.createElement("div");
    name.className = "account-card-name";
    name.textContent = `Account ${key}`;
    card.appendChild(name);

    if (!showDisk) {
      const val = document.createElement("div");
      val.className = "account-card-value";
      val.textContent = String(memVal);
      card.appendChild(val);

      if (changed) {
        const diff = memVal - prevMem;
        const delta = document.createElement("span");
        delta.className = `account-delta ${diff < 0 ? "is-neg" : "is-pos"}`;
        delta.textContent = `${diff > 0 ? "+" : ""}${diff}`;
        card.appendChild(delta);
      }
    } else {
      const split = document.createElement("div");
      split.className = "account-split";

      const memRow = document.createElement("div");
      memRow.className = "account-split-row";
      memRow.innerHTML = `<span class="split-label">Memory</span><span class="split-val">${memVal}</span>`;

      const diskRow = document.createElement("div");
      diskRow.className = "account-split-row";
      diskRow.innerHTML = `<span class="split-label">Disk</span><span class="split-val">${diskVal}</span>`;
      if (diskVal !== memVal) {
        const tag = document.createElement("span");
        tag.className = "mini-tag is-warn";
        tag.textContent = "unflushed";
        diskRow.appendChild(tag);
      }

      split.appendChild(memRow);
      split.appendChild(diskRow);
      card.appendChild(split);
    }

    grid.appendChild(card);
  }

  container.appendChild(grid);
}

export function renderLogList(container, logEntries = []) {
  container.innerHTML = "";
  if (!logEntries.length) {
    const empty = document.createElement("p");
    empty.className = "muted-note";
    empty.textContent = "Log is empty.";
    container.appendChild(empty);
    return;
  }

  const list = document.createElement("ol");
  list.className = "log-list";

  for (const entry of logEntries) {
    const li = document.createElement("li");
    li.className = entry.flushed ? "log-item" : "log-item is-unflushed";

    if (entry.kind === "write") {
      li.textContent = `<${entry.txn}, ${entry.item}, ${entry.oldVal}, ${entry.newVal}>`;
    } else {
      li.textContent = `<${entry.txn}, ${entry.kind}>`;
    }

    const tag = document.createElement("span");
    tag.className = entry.flushed ? "mini-tag is-ok" : "mini-tag is-warn";
    tag.textContent = entry.flushed ? "disk" : "buffer";
    li.appendChild(tag);

    list.appendChild(li);
  }

  container.appendChild(list);
}

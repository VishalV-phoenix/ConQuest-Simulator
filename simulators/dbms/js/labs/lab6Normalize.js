import { LAB6_CONTENT, NORMALIZATION_PRESETS, WIDE_TABLE_ANOMALIES } from "../content/lab6.js";
import {
  checkDependencyPreservation,
  checkLosslessChase,
  classifyNormalForm,
  computeClosureTrace,
  formatFd
} from "../engine/normalize.js";
import { renderExplainPanel } from "../ui/explainPanel.js";
import { renderPredictCard } from "../ui/predictCard.js";

function renderSimpleTable(container, cols, rows, { highlightRowIdx = null, nonAtomicCol = null, nonAtomicSample = null } = {}) {
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "table-scroll";

  if (!cols || cols.length === 0) {
    const p = document.createElement("p");
    p.className = "muted-note";
    p.textContent = "Empty table (no columns).";
    container.appendChild(p);
    return;
  }

  const tbl = document.createElement("table");
  tbl.className = "db-table";
  const thead = document.createElement("thead");
  const hrow = document.createElement("tr");
  for (const c of cols) {
    const th = document.createElement("th");
    th.textContent = c;
    hrow.appendChild(th);
  }
  thead.appendChild(hrow);

  const tbody = document.createElement("tbody");
  rows.forEach((row, idx) => {
    const tr = document.createElement("tr");
    if (idx === highlightRowIdx) tr.className = "is-anomaly-row";
    for (const c of cols) {
      const td = document.createElement("td");
      if (nonAtomicCol && c === nonAtomicCol && idx === 0 && nonAtomicSample) {
        td.textContent = nonAtomicSample;
        td.className = "is-bad-cell";
      } else {
        td.textContent = row[c] ?? "";
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });

  tbl.append(thead, tbody);
  wrap.appendChild(tbl);
  container.appendChild(wrap);
}

/**
 * Projects `originalRows` onto each decomposed table `relations[i]`, deduplicates rows,
 * then natural-joins them back and checks whether the joined rows exactly equal `originalRows`.
 */
function projectAndJoinRows(attrs, originalRows, relations) {
  const projected = relations.map((cols) => {
    if (!cols.length) return { cols: [], rows: [] };
    const seen = new Set();
    const out = [];
    for (const r of originalRows) {
      const proj = {};
      for (const c of cols) proj[c] = r[c];
      const key = JSON.stringify(cols.map((c) => proj[c]));
      if (!seen.has(key)) {
        seen.add(key);
        out.push(proj);
      }
    }
    return { cols: [...cols], rows: out };
  });

  const nonEmpty = projected.filter((p) => p.cols.length > 0);
  const covered = new Set(nonEmpty.flatMap((p) => p.cols));
  const missingCols = attrs.filter((a) => !covered.has(a));

  if (nonEmpty.length === 0 || missingCols.length > 0) {
    return {
      projected,
      joinedRows: [],
      restoresExact: false,
      missingCols,
      spuriousCount: 0
    };
  }

  let accCols = [...nonEmpty[0].cols];
  let accRows = nonEmpty[0].rows.map((r) => ({ ...r }));

  for (let i = 1; i < nonEmpty.length; i++) {
    const next = nonEmpty[i];
    const accSet = new Set(accCols);
    const common = next.cols.filter((c) => accSet.has(c));
    const mergedCols = [...accCols, ...next.cols.filter((c) => !accSet.has(c))];
    const nextAcc = [];
    const seen = new Set();

    for (const left of accRows) {
      for (const right of next.rows) {
        if (!common.every((c) => left[c] === right[c])) continue;
        const combined = { ...left, ...right };
        const key = JSON.stringify(mergedCols.map((c) => combined[c]));
        if (!seen.has(key)) {
          seen.add(key);
          nextAcc.push(combined);
        }
      }
    }
    accCols = mergedCols;
    accRows = nextAcc;
  }

  const origKeys = new Set(originalRows.map((r) => JSON.stringify(attrs.map((a) => r[a]))));
  const joinedKeys = accRows.map((r) => JSON.stringify(attrs.map((a) => r[a])));
  const spuriousCount = joinedKeys.filter((k) => !origKeys.has(k)).length;
  const restoresExact =
    missingCols.length === 0 &&
    spuriousCount === 0 &&
    joinedKeys.length === origKeys.size;

  return {
    projected,
    joinedRows: accRows,
    restoresExact,
    missingCols: [],
    spuriousCount
  };
}

function renderSplitTablesPreview(container, attrs, originalRows, relations, chase) {
  container.innerHTML = "";
  const { projected, joinedRows, restoresExact, missingCols, spuriousCount } = projectAndJoinRows(
    attrs,
    originalRows,
    relations
  );

  const tablesRow = document.createElement("div");
  tablesRow.className = "split-preview-grid";
  projected.forEach((p, idx) => {
    const card = document.createElement("div");
    card.className = "split-preview-card";
    const title = document.createElement("div");
    title.className = "split-preview-head";
    title.textContent = `R${idx + 1}(${p.cols.join(", ") || "empty"}) — ${p.rows.length} row${p.rows.length === 1 ? "" : "s"}`;
    const host = document.createElement("div");
    renderSimpleTable(host, p.cols, p.rows);
    card.append(title, host);
    tablesRow.appendChild(card);
  });

  const verdict = document.createElement("div");
  verdict.className = `classify-pill ${restoresExact && chase.lossless ? "is-ok" : "is-bad"}`;
  verdict.style.marginTop = "8px";
  let msg = "";
  if (missingCols.length > 0) {
    msg = `Cannot restore original: missing column(s) ${missingCols.join(", ")}.`;
  } else if (restoresExact && chase.lossless) {
    msg = `Yes — joining R1..R${projected.filter((p) => p.cols.length).length} restores all ${originalRows.length} original rows with 0 extra rows.`;
  } else if (!chase.lossless && spuriousCount === 0) {
    msg = `Join has ${joinedRows.length} rows on this sample, but Chase warns spurious rows can occur on other valid data.`;
  } else {
    msg = `No — joining produced ${joinedRows.length} rows (${spuriousCount} spurious row${spuriousCount === 1 ? "" : "s"}) instead of ${originalRows.length}.`;
  }
  verdict.innerHTML = `<span class="classify-name">Restores original table on join?</span><strong>${msg}</strong>`;

  container.append(tablesRow, verdict);
}

export function mountLab6({ mainEl, concepts, onCompleteLab, onEnterWorkbench, onExitWorkbench }) {
  let stage = "start"; // start | closure_step | problem | fix | understand | playground
  let testedAnomaly = false;
  let closureIdx = 0;
  let problemSolved = false;

  const empAttrs = WIDE_TABLE_ANOMALIES.cols;
  const empFds = WIDE_TABLE_ANOMALIES.fds;
  const empClosure = computeClosureTrace(empAttrs, empFds, ["EmpID"]);

  function render() {
    mainEl.innerHTML = "";

    if (stage === "playground") {
      renderPlayground();
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "guided-stage";

    const head = document.createElement("div");
    head.className = "guided-head";
    const h2 = document.createElement("h2");
    h2.className = "guided-title";
    const sub = document.createElement("p");
    sub.className = "guided-instruction";
    head.append(h2, sub);

    const visual = document.createElement("div");
    visual.className = "guided-visual";
    const actionArea = document.createElement("div");
    actionArea.className = "guided-actions";

    const addNav = ({ canBack, onBack, nextLabel = "Next", nextDisabled = false, onNext }) => {
      actionArea.innerHTML = "";
      if (canBack) {
        const backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "btn btn-secondary btn-sm";
        backBtn.textContent = "Back";
        backBtn.addEventListener("click", onBack);
        actionArea.appendChild(backBtn);
      }
      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "btn btn-primary btn-lg";
      nextBtn.textContent = nextLabel;
      nextBtn.disabled = nextDisabled;
      nextBtn.addEventListener("click", onNext);
      actionArea.appendChild(nextBtn);
    };

    if (stage === "start") {
      h2.textContent = LAB6_CONTENT.title;
      sub.textContent = "One wide employee table repeats department names. Click an action below to trigger an anomaly.";

      let rows = WIDE_TABLE_ANOMALIES.initialRows.map((r) => ({ ...r }));
      const tableHost = document.createElement("div");
      tableHost.style.width = "100%";
      tableHost.style.maxWidth = "640px";

      const feedback = document.createElement("div");
      feedback.className = "frame-banner";
      feedback.innerHTML = `<span class="badge-op">EmpDept</span> <span>D1 "Engineering" repeats for Ana and Ben. Try update, insert, or delete.</span>`;

      const btns = document.createElement("div");
      btns.className = "inline-controls";

      const enableNext = () => {
        testedAnomaly = true;
        const nextBtn = actionArea.querySelector(".btn-primary");
        if (nextBtn) nextBtn.disabled = false;
      };

      const mkBtn = (label, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-secondary btn-sm";
        b.textContent = label;
        b.addEventListener("click", () => {
          fn();
          enableNext();
        });
        return b;
      };

      btns.append(
        mkBtn("Update D1 only on row 1", () => {
          rows = WIDE_TABLE_ANOMALIES.initialRows.map((r, i) =>
            i === 0 ? { ...r, DeptName: "Platform" } : { ...r }
          );
          renderSimpleTable(tableHost, empAttrs, rows, { highlightRowIdx: 0 });
          feedback.innerHTML = `<span class="badge-op is-bad">Update anomaly</span> <span>Row 1 says D1="Platform" while Row 2 still says D1="Engineering"!</span>`;
        }),
        mkBtn("Insert Dept D3 (no employee)", () => {
          rows = WIDE_TABLE_ANOMALIES.initialRows.map((r) => ({ ...r }));
          renderSimpleTable(tableHost, empAttrs, rows);
          feedback.innerHTML = `<span class="badge-op is-bad">Insert anomaly</span> <span>Rejected: EmpID is NOT NULL, so you cannot add Dept D3 without an employee.</span>`;
        }),
        mkBtn("Delete Cara (Emp 3)", () => {
          rows = WIDE_TABLE_ANOMALIES.initialRows.slice(0, 2).map((r) => ({ ...r }));
          renderSimpleTable(tableHost, empAttrs, rows);
          feedback.innerHTML = `<span class="badge-op is-bad">Delete anomaly</span> <span>Deleting Cara wiped out the last record that Department D2 ("Finance") existed!</span>`;
        })
      );

      renderSimpleTable(tableHost, empAttrs, rows);
      visual.append(feedback, tableHost, btns);

      addNav({
        canBack: false,
        nextLabel: "Next",
        nextDisabled: !testedAnomaly,
        onNext: () => {
          closureIdx = 0;
          stage = "closure_step";
          render();
        }
      });
    } else if (stage === "closure_step") {
      const frame = empClosure.frames[closureIdx];
      h2.textContent = "Find the key of EmpDept with closure X+";
      sub.textContent = frame.note;

      const closureView = document.createElement("div");
      closureView.className = "closure-visual-box";
      const reached = new Set(frame.closure);
      const newlyAdded = new Set(frame.added);
      closureView.innerHTML = `
        <div class="closure-attrs">
          ${empAttrs
            .map(
              (a) =>
                `<span class="attr-pill${reached.has(a) ? " is-reached" : ""}${newlyAdded.has(a) && closureIdx > 0 ? " is-fresh" : ""}">${a}</span>`
            )
            .join("")}
        </div>
        <p class="muted-note" style="margin-top:8px;">Rules (FDs): ${empFds
          .map((f) => `<span class="fd-chip${frame.fd === f ? " is-firing" : ""}">${formatFd(f)}</span>`)
          .join(" ")}</p>
        <p class="muted-note" style="margin-top:6px;">${closureIdx === empClosure.frames.length - 1 ? "Every column is reached, so {EmpID} is the candidate key." : "Click Next to apply the next rule."}</p>
      `;

      visual.appendChild(closureView);

      addNav({
        canBack: true,
        onBack: () => {
          if (closureIdx > 0) {
            closureIdx--;
          } else {
            stage = "start";
          }
          render();
        },
        nextLabel: "Next",
        onNext: () => {
          if (closureIdx < empClosure.frames.length - 1) {
            closureIdx++;
          } else {
            problemSolved = false;
            stage = "problem";
          }
          render();
        }
      });
    } else if (stage === "problem") {
      h2.textContent = "Spot why EmpDept still repeats data";
      sub.textContent = "Select the cause to split the table cleanly.";

      const cardBox = document.createElement("div");
      cardBox.className = "guided-predict";
      renderPredictCard({
        container: cardBox,
        promptText: LAB6_CONTENT.predict.prompt,
        options: LAB6_CONTENT.predict.options,
        concepts,
        onCorrect: () => {
          onCompleteLab(6);
          problemSolved = true;
          const nextBtn = actionArea.querySelector(".btn-primary");
          if (nextBtn) {
            nextBtn.disabled = false;
            nextBtn.focus();
          }
        }
      });
      visual.appendChild(cardBox);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "closure_step";
          render();
        },
        nextLabel: "Next",
        nextDisabled: !problemSolved,
        onNext: () => {
          stage = "fix";
          render();
        }
      });
    } else if (stage === "fix") {
      h2.textContent = "Split into Employees and Departments";
      sub.textContent = "Each fact now lives once, and joining on DeptID restores every original row.";

      const split = WIDE_TABLE_ANOMALIES.recommendedSplit;
      const chase = checkLosslessChase(empAttrs, split, empFds);
      const previewHost = document.createElement("div");
      previewHost.style.width = "100%";
      previewHost.style.maxWidth = "720px";
      renderSplitTablesPreview(previewHost, empAttrs, WIDE_TABLE_ANOMALIES.initialRows, split, chase);
      visual.appendChild(previewHost);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "problem";
          render();
        },
        nextLabel: "Next",
        onNext: () => {
          stage = "understand";
          render();
        }
      });
    } else if (stage === "understand") {
      h2.textContent = "The Normal Form Ladder";
      sub.textContent = "Stricter rules prevent more anomalies at the cost of extra tables and joins.";

      const ladder = document.createElement("div");
      ladder.className = "quick-cards-grid";
      ladder.innerHTML = `
        <div class="explain-item">
          <div class="explain-label">1NF -> 2NF -> 3NF -> BCNF</div>
          <p class="explain-text"><strong>1NF:</strong> atomic cells only.<br/><strong>2NF:</strong> no partial dependency.<br/><strong>3NF:</strong> superkey LHS or prime RHS.<br/><strong>BCNF:</strong> every determinant is a superkey.</p>
        </div>
        <div class="explain-item">
          <div class="explain-label">Trade-off</div>
          <p class="explain-text">3NF always supports lossless + dependency-preserving splits. BCNF is always lossless, but can lose dependency preservation.</p>
        </div>
      `;

      const explainBox = document.createElement("div");
      explainBox.className = "guided-explain-wrap";
      renderExplainPanel({ container: explainBox, explain: LAB6_CONTENT.explain, concepts, open: false });

      visual.append(ladder, explainBox);

      addNav({
        canBack: true,
        onBack: () => {
          stage = "fix";
          render();
        },
        nextLabel: "Open workbench",
        onNext: () => {
          stage = "playground";
          render();
        }
      });
    }

    wrap.append(head, visual, actionArea);
    mainEl.appendChild(wrap);
  }

  function renderPlayground() {
    let presetIdx = 0;
    let activeTab = "key"; // key | problem | split
    let seedAttrs = new Set([NORMALIZATION_PRESETS[0].attrs[0]]);
    let closureStepIdx = 0;
    let nonAtomic = false;
    let problemRevealed = false;
    let relations = NORMALIZATION_PRESETS[0].recommendedSplit.map((r) => [...r]);
    let draggedAttr = null;

    const layout = document.createElement("div");
    layout.className = "sandbox-layout";

    const topBar = document.createElement("div");
    topBar.className = "sandbox-header";
    topBar.innerHTML = `
      <div>
        <h2 class="sandbox-title">${LAB6_CONTENT.title}</h2>
        <p class="sandbox-sub">Pick a table, then walk through finding keys, spotting problems, and splitting cleanly.</p>
      </div>
    `;
    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "btn btn-secondary btn-sm";
    replayBtn.textContent = "Replay guided lesson";
    replayBtn.addEventListener("click", () => {
      onExitWorkbench?.();
      closureIdx = 0;
      stage = "start";
      render();
    });
    topBar.appendChild(replayBtn);

    const presetRow = document.createElement("div");
    presetRow.className = "inline-controls";
    presetRow.dataset.tour = "lab6-presets";

    const tabBar = document.createElement("div");
    tabBar.className = "wb-tabs";
    tabBar.setAttribute("role", "tablist");
    tabBar.dataset.tour = "lab6-tabs";
    const tabs = [
      { id: "key", label: "Find the key" },
      { id: "problem", label: "Spot the problem" },
      { id: "split", label: "Split the table" }
    ];

    const tabPanel = document.createElement("div");
    tabPanel.className = "visual-card";
    tabPanel.setAttribute("role", "tabpanel");

    const explainHost = document.createElement("div");
    renderExplainPanel({ container: explainHost, explain: LAB6_CONTENT.explain, concepts, open: false });

    layout.append(topBar, presetRow, tabBar, tabPanel, explainHost);
    mainEl.appendChild(layout);

    const keyPane = document.createElement("div");
    const probPane = document.createElement("div");
    const splitPane = document.createElement("div");
    tabPanel.append(keyPane, probPane, splitPane);

    function syncTabVisibility() {
      Array.from(tabBar.children).forEach((b) => {
        const isOn = b.dataset.tabId === activeTab;
        b.setAttribute("aria-selected", String(isOn));
        b.className = `wb-tab-btn${isOn ? " is-active" : ""}`;
      });
      keyPane.className = activeTab === "key" ? "" : "hidden";
      probPane.className = activeTab === "problem" ? "" : "hidden";
      splitPane.className = activeTab === "split" ? "" : "hidden";
    }

    function renderTabButtons() {
      tabBar.innerHTML = "";
      for (const t of tabs) {
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "tab");
        b.dataset.tabId = t.id;
        b.textContent = t.label;
        b.addEventListener("click", () => {
          activeTab = t.id;
          syncTabVisibility();
        });
        tabBar.appendChild(b);
      }
      syncTabVisibility();
    }

    function renderTabBody() {
      const preset = NORMALIZATION_PRESETS[presetIdx];
      keyPane.innerHTML = "";
      probPane.innerHTML = "";
      splitPane.innerHTML = "";
      syncTabVisibility();

      // Pane 1: Find the key
      {
        const head = document.createElement("h3");
        head.className = "card-subtitle";
        head.textContent = `Pick starting attributes in ${preset.relationName}(${preset.attrs.join(", ")})`;

        const seedRow = document.createElement("div");
        seedRow.className = "inline-controls";
        for (const a of preset.attrs) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `btn btn-sm ${seedAttrs.has(a) ? "btn-primary" : "btn-secondary"}`;
          btn.textContent = a;
          btn.addEventListener("click", () => {
            if (seedAttrs.has(a)) seedAttrs.delete(a);
            else seedAttrs.add(a);
            closureStepIdx = 0;
            renderTabBody();
          });
          seedRow.appendChild(btn);
        }

        const { frames, isSuperkey } = computeClosureTrace(preset.attrs, preset.fds, Array.from(seedAttrs));
        if (closureStepIdx >= frames.length) closureStepIdx = frames.length - 1;
        const frame = frames[closureStepIdx];
        const seedStr = Array.from(seedAttrs).join(", ") || "∅";

        const banner = document.createElement("div");
        banner.className = "frame-banner";
        banner.style.marginTop = "10px";
        banner.innerHTML = `<span class="badge-op">{${seedStr}}+</span> <span>${frame.note}</span> <span class="step-counter">${closureStepIdx + 1} / ${frames.length}</span>`;

        const reached = new Set(frame.closure);
        const added = new Set(frame.added);
        const attrsBox = document.createElement("div");
        attrsBox.className = "closure-attrs";
        attrsBox.style.marginTop = "10px";
        attrsBox.innerHTML = preset.attrs
          .map(
            (a) =>
              `<span class="attr-pill${reached.has(a) ? " is-reached" : ""}${added.has(a) && closureStepIdx > 0 ? " is-fresh" : ""}">${a}</span>`
          )
          .join("");

        const fdsLine = document.createElement("div");
        fdsLine.className = "fd-list";
        fdsLine.style.marginTop = "10px";
        fdsLine.innerHTML = preset.fds
          .map((f) => `<span class="fd-chip${frame.fd === f ? " is-firing" : ""}">${formatFd(f)}</span>`)
          .join("");

        const nav = document.createElement("div");
        nav.className = "inline-controls";
        nav.style.marginTop = "12px";

        const backB = document.createElement("button");
        backB.type = "button";
        backB.className = "btn btn-secondary btn-sm";
        backB.textContent = "Back";
        backB.disabled = closureStepIdx <= 0;
        backB.addEventListener("click", () => {
          closureStepIdx = Math.max(0, closureStepIdx - 1);
          renderTabBody();
        });

        const nextB = document.createElement("button");
        nextB.type = "button";
        nextB.className = "btn btn-primary btn-sm";
        nextB.textContent = "Next";
        nextB.disabled = closureStepIdx >= frames.length - 1;
        nextB.addEventListener("click", () => {
          closureStepIdx = Math.min(frames.length - 1, closureStepIdx + 1);
          renderTabBody();
        });
        nav.append(backB, nextB);

        const nf = classifyNormalForm(preset.attrs, preset.fds);
        const reachedEnd = closureStepIdx >= frames.length - 1;
        const summary = document.createElement("p");
        summary.className = "muted-note";
        summary.style.marginTop = "10px";
        if (reachedEnd) {
          summary.innerHTML = `<strong>{${seedStr}}+ ${isSuperkey ? "is a superkey" : "is not a superkey"}.</strong> Minimal candidate key(s): ${nf.candidateKeys.map((k) => `(${k.join(", ")})`).join(", ")}.`;
        } else {
          summary.textContent = "Press Next to apply every rule and see whether your selection is a key.";
        }

        const keyControls = document.createElement("div");
        keyControls.dataset.tour = "lab6-key-controls";
        keyControls.append(head, seedRow, banner, attrsBox, fdsLine, nav);

        keyPane.append(keyControls, summary);
      }

      // Pane 2: Spot the problem
      {
        const nf = classifyNormalForm(preset.attrs, preset.fds, { hasNonAtomicCell: nonAtomic });
        const badFds = new Set(nf.violations.filter((v) => v.fd).map((v) => formatFd(v.fd)));

        const top = document.createElement("div");
        top.className = "diag-header";
        top.innerHTML = `
          <div>
            <span class="field-label">Candidate key(s)</span>
            <p class="diag-keys">${nf.candidateKeys.map((k) => `(${k.join(", ")})`).join(", ")}</p>
          </div>
          ${
            problemRevealed
              ? `<div class="nf-badge ${nf.highestForm === "BCNF" ? "is-ok" : nf.highestForm === "3NF" ? "is-warn" : "is-bad"}">Highest form: ${nf.highestForm}</div>`
              : ""
          }
        `;

        const probCtrl = document.createElement("div");
        probCtrl.className = "inline-controls";
        probCtrl.style.marginBottom = "10px";
        probCtrl.dataset.tour = "lab6-problem-controls";

        const oneNfLabel = document.createElement("label");
        oneNfLabel.className = "toggle-row";
        const oneNfCheck = document.createElement("input");
        oneNfCheck.type = "checkbox";
        oneNfCheck.checked = nonAtomic;
        oneNfCheck.addEventListener("change", () => {
          nonAtomic = oneNfCheck.checked;
          problemRevealed = false;
          renderTabBody();
        });
        oneNfLabel.append(oneNfCheck, document.createTextNode(" Put multiple values in one cell (breaks 1NF)"));
        probCtrl.appendChild(oneNfLabel);

        if (!problemRevealed) {
          const checkBtn = document.createElement("button");
          checkBtn.type = "button";
          checkBtn.className = "btn btn-primary btn-sm";
          checkBtn.textContent = "Check normal form";
          checkBtn.addEventListener("click", () => {
            problemRevealed = true;
            renderTabBody();
          });
          probCtrl.appendChild(checkBtn);
        }

        const tableHost = document.createElement("div");
        renderSimpleTable(tableHost, preset.attrs, preset.rows, {
          nonAtomicCol: nonAtomic ? preset.attrs[preset.attrs.length - 1] : null,
          nonAtomicSample: preset.nonAtomicSample
        });

        const fdsBox = document.createElement("div");
        fdsBox.className = "fd-list";
        fdsBox.style.marginTop = "12px";
        fdsBox.innerHTML = preset.fds
          .map((fd) => {
            const s = formatFd(fd);
            const isBad =
              problemRevealed &&
              (badFds.has(s) ||
                nf.violations.some((v) => v.fd && v.fd.lhs.join() === fd.lhs.join() && fd.rhs.includes(v.fd.rhs[0])));
            return `<span class="fd-chip${isBad ? " is-violating" : ""}">${s}</span>`;
          })
          .join("");

        probPane.append(top, probCtrl, tableHost, fdsBox);

        if (problemRevealed) {
          const reason = document.createElement("p");
          reason.className = "muted-note";
          reason.style.marginTop = "8px";
          reason.innerHTML = nf.violations.length
            ? `<strong>Problem found:</strong> ${nf.violations[0].reason}`
            : "No violations: every determinant is a superkey (BCNF).";
          probPane.appendChild(reason);
        }
      }

      // Pane 3: Split the table
      {
        const splitControls = document.createElement("div");
        splitControls.dataset.tour = "lab6-split-controls";
      const ctrl = document.createElement("div");
      ctrl.className = "inline-controls";
      const addTableBtn = document.createElement("button");
      addTableBtn.type = "button";
      addTableBtn.className = "btn btn-secondary btn-sm";
      addTableBtn.textContent = "+ Add table";
      addTableBtn.disabled = relations.length >= 4;
      addTableBtn.addEventListener("click", () => {
        relations.push([]);
        renderTabBody();
      });

      const recBtn = document.createElement("button");
      recBtn.type = "button";
      recBtn.className = "btn btn-secondary btn-sm";
      recBtn.textContent = "Recommended split";
      recBtn.addEventListener("click", () => {
        relations = preset.recommendedSplit.map((r) => [...r]);
        renderTabBody();
      });

      const badBtn = document.createElement("button");
      badBtn.type = "button";
      badBtn.className = "btn btn-secondary btn-sm";
      badBtn.textContent = "Try lossy split";
      badBtn.addEventListener("click", () => {
        const a = preset.attrs;
        relations = [[a[0], a[a.length - 1]], [a[1]]];
        renderTabBody();
      });
      ctrl.append(addTableBtn, recBtn, badBtn);

      const decompTables = document.createElement("div");
      decompTables.className = "decomp-tables";
      relations.forEach((rel, rIdx) => {
        const box = document.createElement("div");
        box.className = "decomp-card";
        box.addEventListener("dragover", (e) => e.preventDefault());
        box.addEventListener("drop", (e) => {
          e.preventDefault();
          if (draggedAttr && !rel.includes(draggedAttr)) {
            rel.push(draggedAttr);
            renderTabBody();
          }
          draggedAttr = null;
        });

        const hdr = document.createElement("div");
        hdr.className = "decomp-card-head";
        hdr.innerHTML = `<strong>R${rIdx + 1} (${rel.join(", ") || "empty"})</strong>`;
        if (relations.length > 1) {
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "sched-chip-del";
          rm.textContent = "×";
          rm.setAttribute("aria-label", `Remove table R${rIdx + 1}`);
          rm.addEventListener("click", () => {
            relations.splice(rIdx, 1);
            renderTabBody();
          });
          hdr.appendChild(rm);
        }

        const chips = document.createElement("div");
        chips.className = "inline-controls";
        for (const attr of preset.attrs) {
          const active = rel.includes(attr);
          const chip = document.createElement("button");
          chip.type = "button";
          chip.draggable = true;
          chip.className = `btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`;
          chip.textContent = attr;
          chip.addEventListener("dragstart", () => {
            draggedAttr = attr;
          });
          chip.addEventListener("click", () => {
            if (active) {
              relations[rIdx] = rel.filter((x) => x !== attr);
            } else {
              rel.push(attr);
            }
            renderTabBody();
          });
          chips.appendChild(chip);
        }

        box.append(hdr, chips);
        decompTables.appendChild(box);
      });

      const chase = checkLosslessChase(preset.attrs, relations, preset.fds);
      const dep = checkDependencyPreservation(preset.attrs, relations, preset.fds);

      const previewHost = document.createElement("div");
      previewHost.style.marginTop = "12px";
      renderSplitTablesPreview(previewHost, preset.attrs, preset.rows, relations, chase);

      const checksGrid = document.createElement("div");
      checksGrid.className = "classify-grid";
      checksGrid.style.marginTop = "8px";
      checksGrid.innerHTML = `
        <div class="classify-pill ${chase.lossless ? "is-ok" : "is-bad"}">
          <span class="classify-name">Lossless Join (Chase)</span>
          <strong>${chase.lossless ? "Yes — lossless" : chase.missingAttrs.length ? `Missing: ${chase.missingAttrs.join(", ")}` : "No — lossy"}</strong>
        </div>
        <div class="classify-pill ${dep.preserved ? "is-ok" : "is-bad"}">
          <span class="classify-name">Dependency Preservation</span>
          <strong>${dep.preserved ? "Yes — all FDs preserved" : `Lost: ${dep.missingFds.map(formatFd).join(", ")}`}</strong>
        </div>
      `;

      splitControls.append(ctrl, decompTables);
      splitPane.append(splitControls, previewHost, checksGrid);
      }
    }

    NORMALIZATION_PRESETS.forEach((p, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn btn-sm ${idx === presetIdx ? "btn-primary" : "btn-secondary"}`;
      b.textContent = p.name;
      b.addEventListener("click", () => {
        presetIdx = idx;
        nonAtomic = false;
        problemRevealed = false;
        closureStepIdx = 0;
        seedAttrs = new Set([p.attrs[0]]);
        relations = p.recommendedSplit.map((r) => [...r]);
        Array.from(presetRow.children).forEach((el, cIdx) => {
          el.className = `btn btn-sm ${cIdx === presetIdx ? "btn-primary" : "btn-secondary"}`;
        });
        renderTabBody();
      });
      presetRow.appendChild(b);
    });

    renderTabButtons();
    renderTabBody();
    onEnterWorkbench?.();
  }

  render();

  return {
    destroy() {}
  };
}

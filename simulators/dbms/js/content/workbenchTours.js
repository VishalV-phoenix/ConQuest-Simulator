const ALL_PROFILES = ["desktop", "tablet", "phone"];

function switchLab6Tab(tabId, ctx) {
  const active = document.querySelector('.wb-tab-btn[aria-selected="true"]');
  if (ctx && active) ctx.prevTab = active.dataset.tabId || null;
  const btn = document.querySelector(`.wb-tab-btn[data-tab-id="${tabId}"]`);
  if (btn && btn.getAttribute("aria-selected") !== "true") {
    btn.click();
  }
}

function restoreLab6Tab(ctx) {
  if (!ctx || !ctx.prevTab) return;
  const btn = document.querySelector(`.wb-tab-btn[data-tab-id="${ctx.prevTab}"]`);
  if (btn && btn.getAttribute("aria-selected") !== "true") {
    btn.click();
  }
}

const PLAYER_LINES = [
  "Next: one step forward.",
  "Back: one step back.",
  "Play: runs automatically.",
  "1x: changes speed.",
  "Reset: restarts the run."
].join("\n");

export const LAB4_DEADLOCK_STEP = [
  {
    id: "lab4-deadlock",
    target: "lab4-deadlock",
    title: "Deadlock policy",
    text: [
      "Detection: finds a waiting loop, aborts the youngest.",
      "Wait-die: older waits, younger aborts.",
      "Wound-wait: older aborts the younger holder, younger waits."
    ].join("\n"),
    placement: ["bottom", "top", "right", "left"],
    profiles: ALL_PROFILES
  }
];

export const WORKBENCH_TOURS = {
  1: [
    {
      id: "lab1-inputs",
      target: "lab1-inputs",
      title: "Balances & amount",
      text: [
        "Start A, Start B: opening balances.",
        "Transfer: amount moved A to B."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab1-toggles",
      target: "lab1-toggles",
      title: "Protection rules",
      text: [
        "Atomicity: on, a half-done transfer is undone; off, it stays.",
        "Check balance: rejects a transfer that would go below zero.",
        'Flush log at commit: off, a "successful" transfer can be lost.'
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab1-player",
      target: "lab1-player",
      title: "Player & crash",
      text: `${PLAYER_LINES}\nCrash Here: cuts the power at the current step.`,
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    }
  ],
  2: [
    {
      id: "lab2-anomaly",
      target: "lab2-anomaly",
      title: "Anomaly",
      text: [
        "Dirty read: reading uncommitted data.",
        "Non-repeatable read: same row, different value.",
        "Phantom: same query, different rows.",
        "Lost update: one write overwrites another."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab2-level",
      target: "lab2-level",
      title: "Isolation level",
      text: [
        "Read Uncommitted: no read locks.",
        "Read Committed: read lock released after reading.",
        "Repeatable Read: read locks kept to the end.",
        "Serializable: also locks ranges against new rows."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab2-player",
      target: "lab2-player",
      title: "Playback controls",
      text: PLAYER_LINES,
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab2-locks",
      target: "lab2-locks",
      title: "Lock panel",
      text: "Lock panel: shows who holds or waits for each item.",
      placement: ["top", "bottom", "left", "right"],
      profiles: ALL_PROFILES
    }
  ],
  3: [
    {
      id: "lab3-builder",
      target: "lab3-builder",
      title: "Presets & builder",
      text: [
        "Preset: loads a ready-made schedule.",
        "Three menus: pick transaction, operation and item.",
        "+ Add: appends it.",
        "×: removes one.",
        "Clear: removes all."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab3-player",
      target: "lab3-player",
      title: "Playback controls",
      text: PLAYER_LINES,
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab3-results",
      target: "lab3-results",
      title: "Schedule results",
      text: [
        "Serializable: equivalent to running one at a time.",
        "Recoverable: commits after whoever it read from.",
        "Cascadeless: reads only committed data.",
        "Strict: no reading or overwriting uncommitted writes."
      ].join("\n"),
      placement: ["top", "bottom", "left", "right"],
      profiles: ALL_PROFILES
    }
  ],
  4: [
    {
      id: "lab4-scenario",
      target: "lab4-scenario",
      title: "Scenario",
      text: "Scenario: picks the problem to watch.",
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab4-mode",
      target: "lab4-mode",
      title: "2PL mode",
      text: [
        "No 2PL: lock and unlock freely.",
        "Basic: no new locks after releasing one.",
        "Strict: keeps write locks until commit or abort.",
        "Rigorous: keeps all locks until then."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab4-order",
      target: "lab4-order",
      title: "Locking order",
      text: [
        "Lock B before unlocking A:",
        "Ticked: T1 takes B first.",
        "Unticked: tries to release A first (Strict and Rigorous still hold it)."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab4-player",
      target: "lab4-player",
      title: "Playback controls",
      text: PLAYER_LINES,
      placement: ["bottom", "top", "right", "left"],
      profiles: ALL_PROFILES
    }
  ],
  5: [
    {
      id: "lab5-presets",
      target: "lab5-presets",
      title: "Presets & WAL",
      text: [
        "Presets: load a ready-made crash.",
        "WAL: on, the log reaches disk before the page; off, it may not."
      ].join("\n"),
      placement: ["right", "bottom", "top", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab5-write",
      target: "lab5-write",
      title: "1. Change data",
      text: [
        "T1/T2: who writes.",
        "Item: which page.",
        "Number: new value.",
        "Write: changes memory only and adds a log record."
      ].join("\n"),
      placement: ["right", "bottom", "top", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab5-save",
      target: "lab5-save",
      title: "2. Save",
      text: [
        "Flush log: saves the log.",
        "Flush page: saves the selected page.",
        "Commit: commits the selected transaction.",
        "Checkpoint: saves log and changed pages.",
        "Greyed buttons unlock when they can be used."
      ].join("\n"),
      placement: ["right", "top", "bottom", "left"],
      profiles: ALL_PROFILES
    },
    {
      id: "lab5-repair",
      target: "lab5-repair",
      highlightTargets: ["lab5-repair", "lab5-player"],
      fallbackTarget: "lab5-repair",
      title: "3. Break and repair",
      text: [
        "Crash: wipes memory.",
        "Recover: undoes uncommitted work, redoes committed work.",
        "Back/Next: follow it step by step.",
        "Reset: start over."
      ].join("\n"),
      placement: ["top", "bottom", "right", "left"],
      profiles: ALL_PROFILES
    }
  ],
  6: [
    {
      id: "lab6-presets",
      target: "lab6-presets",
      highlightTargets: ["lab6-presets", "lab6-tabs"],
      fallbackTarget: "lab6-presets",
      title: "Tables & tabs",
      text: [
        "Table buttons: pick the example.",
        "The three tabs: go left to right."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      before: (ctx) => switchLab6Tab("key", ctx),
      after: restoreLab6Tab,
      profiles: ALL_PROFILES
    },
    {
      id: "lab6-key-controls",
      target: "lab6-key-controls",
      title: "Find the key",
      text: [
        "Click columns to start from.",
        "Next adds what they determine.",
        "Back undoes a step."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      before: (ctx) => switchLab6Tab("key", ctx),
      after: restoreLab6Tab,
      profiles: ALL_PROFILES
    },
    {
      id: "lab6-problem-controls",
      target: "lab6-problem-controls",
      title: "Spot the problem",
      text: [
        "Check normal form: shows the level and the rule that breaks.",
        "1NF checkbox (where shown): puts two values in a cell."
      ].join("\n"),
      placement: ["bottom", "top", "right", "left"],
      before: (ctx) => switchLab6Tab("problem", ctx),
      after: restoreLab6Tab,
      profiles: ALL_PROFILES
    },
    {
      id: "lab6-split-controls",
      target: "lab6-split-controls",
      title: "Split the table",
      text: [
        "+ Add table: new table.",
        "Column chips: click to include.",
        "×: removes a table.",
        "Recommended split and Try lossy split: load a good and a bad example."
      ].join("\n"),
      placement: ["top", "bottom", "right", "left"],
      before: (ctx) => switchLab6Tab("split", ctx),
      after: restoreLab6Tab,
      profiles: ALL_PROFILES
    }
  ]
};

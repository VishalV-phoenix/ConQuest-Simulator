export const LAB5_CONTENT = {
  id: 5,
  title: "Crash and recover (WAL & checkpoints)",
  subtitle: "See RAM vs disk during steal/no-force execution, WAL failures, checkpoints, and undo/redo recovery.",
  concepts: ["wal", "undo", "redo", "steal-no-force", "checkpoint", "aries"],
  guidedPreset: {
    initialDisk: { A: 100, B: 200 },
    actions: [
      { type: "write", txn: "T1", item: "A", value: 150 },
      { type: "commit", txn: "T1" },
      { type: "write", txn: "T2", item: "B", value: 250 },
      { type: "flushPage", item: "B" },
      { type: "crash" }
    ]
  },
  predict: {
    prompt: "Without WAL, T2 writes B=250 and flushes page B to disk BEFORE its log record reaches disk, then power fails. What happens on recovery?",
    options: [
      {
        id: "cannot-undo",
        text: "B stays 250 on disk and cannot be undone",
        correct: true,
        feedback: "Correct. Because {{wal}} was off, the old value B=200 never reached the disk log, so {{undo}} has nothing to restore."
      },
      {
        id: "reverts-to-200",
        text: "Recovery automatically reverts B to 200 from the buffer pool",
        correct: false,
        feedback: "The crash wiped the memory buffer pool and log buffer. Recovery only sees what is on disk."
      },
      {
        id: "redo-fixes",
        text: "REDO restores B to 200 during the forward pass",
        correct: false,
        feedback: "{{redo}} reapplies committed writes, while {{undo}} removes uncommitted writes — and neither works if the log record was lost in RAM."
      }
    ]
  },
  ariesCard: {
    title: "How this compares to ARIES",
    body: "Real-world engines often use ARIES recovery (Analysis -> Redo by repeating history -> Undo). Here you are seeing a simpler Undo-then-Redo model that relies on strict schedules (no two uncommitted transactions write the same item)."
  },
  explain: {
    what:
      "{{wal}} guarantees that every log record reaches disk before the dirty data page it describes, and before commit returns. Recovery pairs {{undo}} (backwards) and {{redo}} (forwards).",
    why:
      "Real systems use {{steal-no-force}} for speed: uncommitted dirty pages can reach disk (steal -> needs undo), and committed pages stay in RAM at commit (no-force -> needs redo).",
    how:
      "After a crash, scan the disk log backwards to {{undo}} uncommitted writers using old values, then scan forward from the latest {{checkpoint}} to {{redo}} committed updates using new values.",
    tradeoff:
      "WAL adds sequential log writes and a commit flush, which is far cheaper than flushing random data pages on every commit. Checkpoints bound redo length at the cost of periodic dirty-page flushes."
  }
};

export const LAB1_CONTENT = {
  id: 1,
  title: "Bank transfer and crash (ACID)",
  subtitle: "Group debit A and credit B into a transaction so crashes and bad inputs leave valid balances.",
  concepts: ["transaction", "atomicity", "consistency", "durability", "wal", "undo", "redo"],
  predict: {
    prompt:
      "Predict: A = 500, B = 300, transfer = 100. Atomicity is OFF, and power fails right after writing A. What ends up stored?",
    options: [
      {
        id: "lost",
        text: "A = 400, B = 300 (100 is missing)",
        correct: true,
        feedback: "Correct. Without {{atomicity}} and {{undo}}, debit A stays applied while credit B never ran."
      },
      {
        id: "restored",
        text: "A = 500, B = 300 (automatically restored)",
        correct: false,
        feedback: "Not without Atomicity enabled: only the recovery manager's {{undo}} log restores A = 500."
      },
      {
        id: "completed",
        text: "A = 400, B = 400 (transfer finishes after reboot)",
        correct: false,
        feedback: "Only {{committed|Committed}} transactions are redone; an uncommitted crash cannot finish B."
      }
    ]
  },
  explain: {
    what:
      "A {{transaction}} groups debit A and credit B into one all-or-nothing unit of work governed by the {{atomicity}}, {{consistency}}, {{isolation}}, and {{durability}} rules.",
    why:
      "Without Atomicity, a crash between debiting A and crediting B leaves money missing. Without Consistency checks, balances can go negative. Without Durability ({{wal}}), a user is told \"success\" before the commit record reaches disk and the transfer vanishes on power loss.",
    how:
      "Every change writes a log record (<T, item, old, new>). On a mid-flight crash or constraint failure, the recovery manager enforces Atomicity via {{undo}} (restoring old values). At commit, flushing the log enforces Durability so committed writes survive via {{redo}}.",
    tradeoff:
      "Checking constraints and flushing log records to disk at commit adds latency per transfer compared to buffering changes purely in memory."
  }
};

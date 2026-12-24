export const LAB3_CONTENT = {
  id: 3,
  title: "Schedule detective (serializability)",
  subtitle: "Test schedules for conflicts, cycles, equivalent serial order, and recoverability.",
  concepts: [
    "conflict-serializable",
    "precedence-graph",
    "recoverable-schedule",
    "cascadeless-schedule",
    "strict-schedule"
  ],
  predict: {
    prompt: "R2(A) before W1(A) adds T2 -> T1, and R1(A) before W2(A) adds T1 -> T2. What does this cycle mean?",
    options: [
      {
        id: "not-serial",
        text: "Not conflict serializable (no equivalent serial order)",
        correct: true,
        feedback: "Correct. A cycle in the {{precedence-graph}} means you cannot swap non-conflicting operations to reach any serial order."
      },
      {
        id: "serial-t1-t2",
        text: "Serializable in the order T1, T2",
        correct: false,
        feedback: "T2 -> T1 requires T2 before T1, while T1 -> T2 requires T1 before T2 — a contradiction."
      },
      {
        id: "not-recoverable",
        text: "Serializable, just not recoverable",
        correct: false,
        feedback: "Serializability and recoverability are separate properties, and here a cycle already rules out conflict serializability."
      }
    ]
  },
  explain: {
    what:
      "A schedule is {{conflict-serializable}} if non-conflicting swaps turn it into a serial run. Separately, recoverability classifies abort safety: {{recoverable-schedule|recoverable}} -> {{cascadeless-schedule|cascadeless}} -> {{strict-schedule|strict}}.",
    why:
      "Interleaving speeds up throughput, but cycles produce anomalies (like lost updates), and reading/overwriting uncommitted data breaks abort safety.",
    how:
      "Build a {{precedence-graph}} by adding Ti -> Tj for every R-W, W-R, or W-W conflict on the same item where Ti comes first. No cycle means conflict serializable, and a topological order gives the equivalent serial order.",
    tradeoff:
      "Strict is inside cascadeless, which is inside recoverable. Serializability is separate: a schedule can be conflict serializable yet unrecoverable (such as W1(A) R2(A) C2 C1)."
  }
};

export const LAB2_CONTENT = {
  id: 2,
  title: "Isolation playground",
  subtitle: "See how read, write, and range lock rules control concurrency anomalies.",
  concepts: [
    "isolation",
    "lost-update",
    "dirty-read",
    "non-repeatable-read",
    "phantom-read",
    "shared-lock",
    "exclusive-lock",
    "deadlock",
    "mvcc"
  ],
  teachingNote:
    "This is a lock-based teaching model. Real databases, especially those using MVCC, can behave differently.",
  predict: {
    prompt: "Both T1 and T2 read A = 100, then T1 writes 120 and T2 writes 130. What happened?",
    options: [
      {
        id: "lost",
        text: "T2 overwrote T1's +20 (Lost update)",
        correct: true,
        feedback: "Correct. Because Read Uncommitted uses no read locks, both transactions read 100 and T2 overwrote 120 with 130."
      },
      {
        id: "sum",
        text: "Both +20 and +30 were combined to make A = 150",
        correct: false,
        feedback: "Each transaction computed its new value from the 100 it read, so T2 wrote 130 directly."
      },
      {
        id: "blocked",
        text: "T2 waited to read until T1 finished",
        correct: false,
        feedback: "Under Read Uncommitted, neither transaction took an S lock on read, so T2 read 100 right away before blocking on X(A)—meaning T2 still overwrote T1's +20."
      }
    ]
  },
  explain: {
    what:
      "{{isolation|Isolation}} controls how interleaved transactions interact. SQL defines four standard levels (Read Uncommitted, Read Committed, Repeatable Read, Serializable) trading anomalies against concurrency.",
    why:
      "Running transactions one after another is safe but slow. Running them together without lock rules causes {{dirty-read|dirty reads}}, {{non-repeatable-read|non-repeatable reads}}, {{phantom-read|phantoms}}, and {{lost-update|lost updates}}.",
    how:
      "In this lock-based model, Read Committed takes short {{shared-lock|S locks}} to block dirty reads, Repeatable Read holds S locks until commit (which catches lost-update upgrades in a {{deadlock}}), and Serializable adds range locks to stop phantoms.",
    tradeoff:
      "Higher isolation means fewer anomalies but less concurrency (more blocking or aborts). Real systems often use {{mvcc|MVCC snapshots}} so readers do not block writers — implementations vary."
  }
};

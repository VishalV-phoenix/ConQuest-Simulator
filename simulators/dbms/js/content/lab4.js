export const LAB4_CONTENT = {
  id: 4,
  title: "Lock manager (2PL & deadlocks)",
  subtitle: "See why locks need growing & shrinking phases, Strict 2PL, and deadlock policies.",
  concepts: [
    "two-phase-locking",
    "strict-2pl",
    "rigorous-2pl",
    "cascading-abort",
    "deadlock",
    "wait-die",
    "wound-wait",
    "timestamp-ordering",
    "mvcc"
  ],
  predict: {
    prompt: "T1 moved 50 from A to B (A=100, B=100), yet T2 read A + B = 150. Why?",
    options: [
      {
        id: "early-unlock",
        text: "T1 unlocked A before locking B, letting T2 read half-moved money",
        correct: true,
        feedback: "Correct. Without {{two-phase-locking|2PL}}, T1 released A early and T2 read A=50 before B became 150."
      },
      {
        id: "xlock-bug",
        text: "Exclusive locks allow concurrent reads",
        correct: false,
        feedback: "X locks block reads while held, but No 2PL allowed T1 to drop X(A) before locking B."
      },
      {
        id: "timestamp",
        text: "T2 ran after T1 committed",
        correct: false,
        feedback: "T2 read B = 100 before T1 ever updated B to 150."
      }
    ]
  },
  explain: {
    what:
      "{{two-phase-locking|Two-Phase Locking (2PL)}} splits every transaction into a growing phase (acquire locks only) and a shrinking phase (release locks only). {{strict-2pl|Strict 2PL}} holds X locks until commit; {{rigorous-2pl|Rigorous 2PL}} holds S and X.",
    why:
      "Without 2PL, unlocking one item before locking the next breaks serializability. With Basic 2PL, early release before commit allows {{cascading-abort|cascading aborts}}. Neither prevents {{deadlock}}.",
    how:
      "Once a transaction unlocks any lock, requesting another lock is rejected. Deadlocks are resolved via wait-for cycle detection (abort youngest) or prevented using timestamps ({{wait-die}} / {{wound-wait}}), where restarted transactions keep their original timestamp.",
    tradeoff:
      "2PL guarantees serializability, but Strict 2PL reduces concurrency while X locks sit idle until commit, and deadlocks still require detection or prevention."
  },
  quickCards: [
    {
      id: "timestamp-ordering",
      title: "Timestamp ordering",
      text: "Each transaction gets a timestamp; conflicting operations must execute in timestamp order, or the later-arriving transaction aborts and restarts. No locks, so no deadlocks."
    },
    {
      id: "mvcc",
      title: "MVCC",
      text: "Keep several versions of a row; readers see a consistent snapshot and do not block writers. Used by many modern databases (for example PostgreSQL)."
    }
  ]
};

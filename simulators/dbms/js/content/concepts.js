export const concepts = {
  transaction: {
    term: "Transaction",
    what: "A logical unit of work grouping multiple database steps (such as debit A and credit B) that follows the ACID rules.",
    why: "Without grouping steps into a transaction, a crash between steps leaves money missing and concurrent access can corrupt rows.",
    cost: "Requires logging and concurrency control, adding some CPU and I/O overhead.",
    related: ["atomicity", "consistency", "isolation", "durability"]
  },
  atomicity: {
    term: "Atomicity",
    what: "All or nothing: either every operation in the transaction takes effect, or none of them do.",
    why: "Prevents partial updates such as debiting Account A without crediting Account B after a crash.",
    cost: "The recovery manager must record old values in the log to undo unfinished transactions.",
    related: ["undo", "transaction", "durability"]
  },
  consistency: {
    term: "Consistency",
    what: "Each transaction moves the database from one valid state to another so all constraints hold.",
    why: "Stops invalid states such as negative account balances or broken foreign keys.",
    cost: "Checking constraints on every write adds validation work alongside application logic.",
    related: ["atomicity", "isolation", "durability"]
  },
  isolation: {
    term: "Isolation",
    what: "Concurrent transactions behave as if they ran one at a time.",
    why: "Prevents lost updates, dirty reads, non-repeatable reads, and phantom reads when users touch rows at the same time.",
    cost: "Stricter isolation causes more blocking or aborts, reducing concurrent throughput.",
    related: ["transaction", "consistency"]
  },
  durability: {
    term: "Durability",
    what: "Once a transaction commits, its changes survive a crash or power loss.",
    why: "Without durability, a user can be told \"success\" while the data vanishes after power loss.",
    cost: "Commit must wait until the commit record (and log records under WAL) is flushed safely to disk.",
    related: ["wal", "redo", "atomicity"]
  },
  wal: {
    term: "Write-Ahead Logging (WAL)",
    what: "The rule that log records must reach stable storage before the data page they describe, and all of a transaction's log records must be on disk before it commits.",
    why: "Makes both undo (atomicity) and redo (durability) possible after a crash because the log is always on disk before the data.",
    cost: "Adds sequential log writes and a commit-time disk flush.",
    related: ["undo", "redo", "durability"]
  },
  undo: {
    term: "Undo",
    what: "Rolling back an uncommitted transaction by restoring old values from its log records.",
    why: "Enforces atomicity when a transaction fails or crashes before committing.",
    cost: "Requires recording old values in the log before dirty pages are overwritten.",
    related: ["atomicity", "wal", "redo"]
  },
  redo: {
    term: "Redo",
    what: "Reapplying new values from log records for transactions that already have a commit record on disk.",
    why: "Enforces durability after a crash wipes changes that were only in memory.",
    cost: "Recovery must scan forward from the checkpoint and replay committed updates.",
    related: ["durability", "wal", "undo"]
  },
  committed: {
    term: "Committed",
    what: "The final state of a transaction once all its operations succeed and its commit record is flushed to the log.",
    why: "Only committed transactions have permanent effects; uncommitted crashes must be rolled back via undo, never finished forward.",
    cost: "Requires flushing the commit log record to stable storage before reporting success.",
    related: ["transaction", "durability", "wal", "redo"]
  },
  "lost-update": {
    term: "Lost update",
    what: "Two transactions read the same value and both write; the second write overwrites the first.",
    why: "Example: A=100, T1 and T2 both read 100. T1 writes 120, T2 writes 130, so T1's +20 is lost.",
    cost: "Preventing lost updates with locks requires holding read locks across the write (causing deadlock/abort if both upgrade).",
    related: ["isolation", "shared-lock", "deadlock"]
  },
  "dirty-read": {
    term: "Dirty read",
    what: "Reading data written by an uncommitted transaction.",
    why: "If T1 writes A=50, T2 reads 50, and T1 rolls back, T2 used a value that never existed.",
    cost: "Prevented by acquiring a short shared lock before reading so readers wait while an exclusive lock is held.",
    related: ["isolation", "shared-lock", "exclusive-lock"]
  },
  "non-repeatable-read": {
    term: "Non-repeatable read",
    what: "Reading the same row twice in one transaction gives different values because another transaction committed an update in between.",
    why: "Breaks stable reads within one transaction (for example reading A=100 then A=150).",
    cost: "Holding shared locks until commit blocks concurrent writers until the reader finishes.",
    related: ["isolation", "shared-lock", "phantom-read"]
  },
  "phantom-read": {
    term: "Phantom read",
    what: "Running the same range query twice in one transaction returns a different set of rows because another transaction inserted matching rows.",
    why: "Row locks on existing rows do not block newly inserted rows unless range/predicate locks are used.",
    cost: "Range locks (Serializable) block concurrent inserts into the matched predicate range.",
    related: ["isolation", "non-repeatable-read", "mvcc"]
  },
  "shared-lock": {
    term: "Shared lock (S)",
    what: "A read lock: multiple transactions can hold S locks on the same item simultaneously, but none can acquire X.",
    why: "Allows concurrent reading while stopping writers from modifying an item mid-read.",
    cost: "Holding S locks until commit prevents writers from updating the row and can cause upgrade deadlocks.",
    related: ["exclusive-lock", "deadlock", "isolation"]
  },
  "exclusive-lock": {
    term: "Exclusive lock (X)",
    what: "A write lock: only one transaction can hold an X lock on an item, blocking all other S or X requests.",
    why: "Stops dirty reads and conflicting concurrent writes to the same item.",
    cost: "Other transactions requesting S or X on that item must wait until the holder commits or aborts.",
    related: ["shared-lock", "dirty-read", "deadlock"]
  },
  deadlock: {
    term: "Deadlock",
    what: "Two or more transactions wait for locks held by each other, creating a cycle in the wait-for graph.",
    why: "In a lock-based model under Repeatable Read, two transactions both holding S(A) and requesting X(A) wait forever unless one aborts.",
    cost: "Requires deadlock detection (abort a victim) or prevention, causing wasted work for the restarted transaction.",
    related: ["shared-lock", "exclusive-lock", "lost-update"]
  },
  mvcc: {
    term: "MVCC (Multi-Version Concurrency Control)",
    what: "Keep several versions of a row so readers see a consistent snapshot without blocking writers.",
    why: "Improves read concurrency compared to pure lock-based isolation. Used by modern databases such as PostgreSQL.",
    cost: "Requires maintaining old row versions (and later vacuuming/cleaning them up). Note: real MVCC implementations differ from lock-based teaching models.",
    related: ["isolation", "phantom-read", "timestamp-ordering"]
  },
  "two-phase-locking": {
    term: "Two-Phase Locking (2PL)",
    what: "A locking protocol with a growing phase (only acquire locks) followed by a shrinking phase (only release locks).",
    why: "Once you release a lock, you may never acquire another. This guarantees conflict serializability while transactions run.",
    cost: "Basic 2PL allows cascading rollbacks if locks are released before commit, and does not prevent deadlocks.",
    related: ["strict-2pl", "rigorous-2pl", "deadlock"]
  },
  "strict-2pl": {
    term: "Strict 2PL",
    what: "Hold all exclusive (X) locks until the transaction commits or aborts.",
    why: "Prevents dirty reads and cascading rollbacks because nobody can read uncommitted writes.",
    cost: "Holds X locks longer than Basic 2PL and still allows deadlocks, requiring detection or prevention.",
    related: ["two-phase-locking", "rigorous-2pl", "cascading-abort"]
  },
  "rigorous-2pl": {
    term: "Rigorous 2PL",
    what: "Hold all locks (both S and X) until the transaction commits or aborts.",
    why: "Even simpler to enforce strictness and serializability order (equivalent to commit order).",
    cost: "Reduces read concurrency since shared locks are held all the way to commit.",
    related: ["two-phase-locking", "strict-2pl"]
  },
  "cascading-abort": {
    term: "Cascading abort",
    what: "When T1 aborts after T2 read T1's uncommitted write, forcing T2 to abort as well.",
    why: "Happens under Basic 2PL if T1 unlocks an item before committing and then fails.",
    cost: "Avoided by holding X locks until commit/abort (Strict 2PL).",
    related: ["strict-2pl", "dirty-read"]
  },
  "wait-die": {
    term: "Wait-die (deadlock prevention)",
    what: "Uses timestamps (smaller = older): an older requester waits for a younger holder; a younger requester dies (aborts and restarts keeping its original timestamp).",
    why: "Prevents wait-for cycles cleanly without running cycle detection.",
    cost: "Can abort younger transactions unnecessarily even when no cycle would have formed.",
    related: ["wound-wait", "deadlock"]
  },
  "wound-wait": {
    term: "Wound-wait (deadlock prevention)",
    what: "Uses timestamps (smaller = older): an older requester wounds (immediately aborts) a younger holder; a younger requester waits.",
    why: "Favors older transactions and breaks cycles preemptively; restarted victims keep their original timestamp so they eventually become oldest.",
    cost: "Immediately aborts the younger holder whenever an older transaction needs its lock.",
    related: ["wait-die", "deadlock"]
  },
  "timestamp-ordering": {
    term: "Timestamp ordering",
    what: "Each transaction gets a timestamp; conflicting operations must execute in timestamp order or the later-arriving transaction aborts and restarts.",
    why: "Guarantees serializability with no locks at all, so deadlocks cannot happen.",
    cost: "Can cause frequent restarts under high contention.",
    related: ["mvcc", "wait-die"]
  },
  "conflict-serializable": {
    term: "Conflict serializable",
    what: "A schedule that can be turned into a serial schedule by swapping only non-conflicting operations.",
    why: "Guarantees the interleaved execution produces the exact same outcome as running transactions one at a time.",
    cost: "Checking conflicts after the fact is impractical in runtime systems; databases enforce it upfront using 2PL.",
    related: ["precedence-graph", "two-phase-locking"]
  },
  "precedence-graph": {
    term: "Precedence graph",
    what: "A directed graph with an edge Ti -> Tj whenever an operation of Ti conflicts with (R-W, W-R, or W-W on the same item) and comes before one of Tj.",
    why: "No cycle means the schedule is conflict serializable, and a topological sort gives the equivalent serial order.",
    cost: "Requires analyzing all pairwise operations on shared items.",
    related: ["conflict-serializable"]
  },
  "recoverable-schedule": {
    term: "Recoverable schedule",
    what: "If Tj reads from Ti, Ti must commit before Tj commits.",
    why: "So we never need to undo an already-committed transaction if Ti later aborts.",
    cost: "Can force a reader Tj to wait to commit until its writer Ti commits.",
    related: ["cascadeless-schedule", "strict-schedule"]
  },
  "cascadeless-schedule": {
    term: "Cascadeless (ACA) schedule",
    what: "Tj may only read data written by Ti after Ti has already committed.",
    why: "Avoids cascading rollbacks completely because no transaction ever reads uncommitted data.",
    cost: "Every cascadeless schedule is recoverable, though readers wait longer for writers to commit.",
    related: ["recoverable-schedule", "strict-schedule"]
  },
  "strict-schedule": {
    term: "Strict schedule",
    what: "No read or write of an item written by Ti is allowed until Ti commits or aborts.",
    why: "Makes undo simple: restoring the old value works without clobbering another transaction's concurrent write.",
    cost: "Strict is inside cascadeless, which is inside recoverable; enforces the tightest waiting on writers.",
    related: ["cascadeless-schedule", "strict-2pl"]
  },
  checkpoint: {
    term: "Checkpoint",
    what: "Periodically flushing dirty buffer pages to disk and writing a checkpoint record in the log.",
    why: "So redo recovery can start from the latest checkpoint instead of replaying the entire log from the beginning.",
    cost: "Causes brief I/O bursts when flushing dirty pages; undo may still scan before the checkpoint for active transactions.",
    related: ["wal", "redo", "undo"]
  },
  "steal-no-force": {
    term: "Steal + No-force",
    what: "Steal lets the buffer manager write an uncommitted dirty page to disk; No-force means commit only flushes the log, not the data pages.",
    why: "Gives high performance in real DBMS engines because RAM stays flexible and commits avoid random data-page disk writes.",
    cost: "Requires both UNDO (to clean up stolen uncommitted pages) and REDO (to restore committed no-force changes).",
    related: ["wal", "undo", "redo"]
  },
  aries: {
    term: "ARIES",
    what: "An industrial recovery algorithm with three phases: analysis (find active transactions and dirty pages), redo (repeat history), and undo (roll back unfinished transactions).",
    why: "Supports fine-grained logging and crashes during recovery safely, unlike simpler two-pass undo-then-redo models.",
    cost: "More complex log record metadata (LSNs, prevLSN, compensation log records).",
    related: ["wal", "checkpoint", "steal-no-force"]
  },
  "functional-dependency": {
    term: "Functional dependency (X -> Y)",
    what: "A constraint stating that whenever two rows agree on attribute(s) X, they must also agree on Y (X determines Y).",
    why: "Formalizes the semantic rules of a table so you can spot redundant facts and split tables systematically.",
    cost: "Enforcing complex dependencies across split tables can require joins.",
    related: ["closure", "candidate-key"]
  },
  closure: {
    term: "Attribute closure (X+)",
    what: "The set of all attributes you can reach starting from X by repeatedly applying the functional dependencies.",
    why: "Tests whether X is a superkey (X+ equals all attributes) and drives key finding and normal-form checks.",
    cost: "Computed iteratively over the FD list.",
    related: ["functional-dependency", "candidate-key"]
  },
  "candidate-key": {
    term: "Candidate key",
    what: "A minimal superkey: a set of attributes whose closure reaches every attribute, with no redundant attributes.",
    why: "Determines which attributes are prime (part of some candidate key) vs non-prime when checking 2NF, 3NF, and BCNF.",
    cost: "A relation can have multiple candidate keys (for example (Student, Subject) and (Student, Teacher)).",
    related: ["closure", "2nf", "3nf"]
  },
  "1nf": {
    term: "First Normal Form (1NF)",
    what: "Every cell holds one atomic value, with no repeating groups or comma-separated lists.",
    why: "Makes querying and dependency checking well-defined; functional dependencies cannot detect multi-valued cells.",
    cost: "Requires splitting multi-valued attributes into separate rows or tables.",
    related: ["2nf", "functional-dependency"]
  },
  "2nf": {
    term: "Second Normal Form (2NF)",
    what: "1NF plus no partial dependency: no non-prime attribute depends on only part of a composite candidate key.",
    why: "Stops repeating product or entity details across every line item of a composite key.",
    cost: "Applies only when at least one candidate key is composite; fixing it introduces a separate lookup table.",
    related: ["1nf", "3nf", "candidate-key"]
  },
  "3nf": {
    term: "Third Normal Form (3NF)",
    what: "2NF plus no transitive dependency: for every non-trivial FD X -> A, either X is a superkey or A is a prime attribute.",
    why: "Eliminates transitive chains (such as EmpID -> DeptID -> DeptName) while guaranteeing lossless and dependency-preserving splits.",
    cost: "Requires joining split tables back together on queries that span them.",
    related: ["2nf", "bcnf", "dependency-preserving"]
  },
  bcnf: {
    term: "Boyce-Codd Normal Form (BCNF)",
    what: "For every non-trivial FD X -> Y, the determinant X must be a superkey.",
    why: "Eliminates even the rare redundancy left when a non-superkey determines a prime attribute (such as Teacher -> Subject).",
    cost: "A BCNF decomposition is always lossless, but is NOT always dependency-preserving.",
    related: ["3nf", "lossless-join", "dependency-preserving"]
  },
  "lossless-join": {
    term: "Lossless join",
    what: "Joining the decomposed smaller tables reproduces the exact original rows without spurious extra tuples.",
    why: "Mandatory for every valid decomposition — otherwise querying the split tables invents fake rows.",
    cost: "Verified using the Chase test or checking that the common attributes form a key in one of the pieces.",
    related: ["dependency-preserving", "3nf", "bcnf"]
  },
  "dependency-preserving": {
    term: "Dependency preservation",
    what: "Every functional dependency can be checked inside a single smaller table (or via projected local FDs) without joining.",
    why: "Lets the database enforce constraints cheaply on single-table writes.",
    cost: "Always achievable up to 3NF, but not always achievable when decomposing all the way to BCNF.",
    related: ["lossless-join", "3nf", "bcnf"]
  }
};

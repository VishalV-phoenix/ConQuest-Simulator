/**
 * Pure normalization & dependency-theory engine for Lab 6: Normalization workbench.
 * Supports relations with up to 6 attributes, animated/stepped attribute closure,
 * candidate key discovery, 1NF/2NF/3NF/BCNF diagnosis, Chase lossless-join test,
 * and dependency preservation checks. Never touches the DOM.
 */

export const NORMAL_FORM_ORDER = ["UNF", "1NF", "2NF", "3NF", "BCNF"];

function isSubset(sub, supSet) {
  for (const x of sub) {
    if (!supSet.has(x)) return false;
  }
  return true;
}

function isStrictSubset(sub, sup) {
  if (sub.length >= sup.length) return false;
  const supSet = new Set(sup);
  return isSubset(sub, supSet);
}

export function formatFd(fd) {
  const lhs = fd.lhs.length === 1 ? fd.lhs[0] : `(${fd.lhs.join(", ")})`;
  const rhs = fd.rhs.length === 1 ? fd.rhs[0] : fd.rhs.join(", ");
  return `${lhs} -> ${rhs}`;
}

/**
 * Computes attribute closure X+ step-by-step, emitting one frame per applied FD.
 */
export function computeClosureTrace(attrs, fds, seedAttrs) {
  if (attrs.length > 6) {
    throw new Error("Normalization workbench supports at most 6 attributes.");
  }

  const attrSet = new Set(attrs);
  const closure = [];
  const closureSet = new Set();

  for (const a of seedAttrs) {
    if (attrSet.has(a) && !closureSet.has(a)) {
      closureSet.add(a);
      closure.push(a);
    }
  }

  const frames = [
    {
      step: 0,
      fd: null,
      added: [...closure],
      closure: [...closure],
      note:
        closure.length > 0
          ? `Start with {${closure.join(", ")}}.`
          : "Select one or more attributes to compute their closure X+."
    }
  ];

  let step = 1;
  let changed = true;
  while (changed) {
    changed = false;
    for (const fd of fds) {
      if (!isSubset(fd.lhs, closureSet)) continue;
      const newlyAdded = fd.rhs.filter((r) => attrSet.has(r) && !closureSet.has(r));
      if (newlyAdded.length > 0) {
        for (const r of newlyAdded) {
          closureSet.add(r);
          closure.push(r);
        }
        changed = true;
        frames.push({
          step: step++,
          fd,
          added: newlyAdded,
          closure: [...closure],
          note: `Since {${fd.lhs.join(", ")}} is in the closure, ${formatFd(fd)} adds ${newlyAdded.join(", ")}.`
        });
      }
    }
  }

  const isSuperkey = attrs.length > 0 && closure.length === attrs.length;
  return {
    closure,
    isSuperkey,
    frames
  };
}

/**
 * Finds all minimal superkeys (candidate keys), plus prime and non-prime attributes.
 */
export function findCandidateKeys(attrs, fds) {
  if (attrs.length > 6) {
    throw new Error("Normalization workbench supports at most 6 attributes.");
  }

  const n = attrs.length;
  const subsetsBySize = [];
  for (let mask = 1; mask < 1 << n; mask++) {
    const sub = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) sub.push(attrs[i]);
    }
    subsetsBySize.push(sub);
  }
  subsetsBySize.sort((a, b) => a.length - b.length);

  const candidateKeys = [];
  for (const sub of subsetsBySize) {
    const alreadyHasSmallerKey = candidateKeys.some((key) => {
      const subSet = new Set(sub);
      return key.every((k) => subSet.has(k));
    });
    if (alreadyHasSmallerKey) continue;

    const { isSuperkey } = computeClosureTrace(attrs, fds, sub);
    if (isSuperkey) {
      candidateKeys.push(sub);
    }
  }

  const primeSet = new Set();
  for (const key of candidateKeys) {
    for (const a of key) primeSet.add(a);
  }
  const primeAttrs = attrs.filter((a) => primeSet.has(a));
  const nonPrimeAttrs = attrs.filter((a) => !primeSet.has(a));

  return {
    candidateKeys,
    primeAttrs,
    nonPrimeAttrs
  };
}

/**
 * Classifies the highest normal form (UNF, 1NF, 2NF, 3NF, BCNF) and lists every violating FD.
 */
export function classifyNormalForm(attrs, fds, { hasNonAtomicCell = false } = {}) {
  const { candidateKeys, primeAttrs, nonPrimeAttrs } = findCandidateKeys(attrs, fds);
  const primeSet = new Set(primeAttrs);

  const singletonFds = [];
  for (const fd of fds) {
    for (const a of fd.rhs) {
      if (!fd.lhs.includes(a)) {
        singletonFds.push({ lhs: [...fd.lhs], rhs: [a], sourceFd: fd });
      }
    }
  }

  const partialViolations = [];
  const transitiveViolations = [];
  const bcnfViolations = [];

  for (const sfd of singletonFds) {
    const a = sfd.rhs[0];
    const lhsSuperkey = computeClosureTrace(attrs, fds, sfd.lhs).isSuperkey;
    if (lhsSuperkey) continue;

    bcnfViolations.push({
      fd: sfd,
      level: "BCNF",
      reason: `${formatFd(sfd)}: determinant {${sfd.lhs.join(", ")}} is not a superkey.`
    });

    const aIsPrime = primeSet.has(a);
    if (!aIsPrime) {
      const isPartial = candidateKeys.some((k) => isStrictSubset(sfd.lhs, k));
      if (isPartial) {
        partialViolations.push({
          fd: sfd,
          level: "2NF",
          reason: `${formatFd(sfd)}: non-prime attribute ${a} depends on only part of a candidate key.`
        });
      } else {
        transitiveViolations.push({
          fd: sfd,
          level: "3NF",
          reason: `${formatFd(sfd)}: {${sfd.lhs.join(", ")}} is not a superkey and ${a} is non-prime.`
        });
      }
    }
  }

  // Also catch multi-hop partial dependencies (X subset of key -> non-prime via F+)
  if (partialViolations.length === 0) {
    for (const key of candidateKeys) {
      if (key.length <= 1) continue;
      for (let i = 0; i < key.length; i++) {
        const sub = key.filter((_, idx) => idx !== i);
        const { closure } = computeClosureTrace(attrs, fds, sub);
        const subNonPrime = closure.filter((a) => !primeSet.has(a));
        if (subNonPrime.length > 0 && transitiveViolations.length > 0) {
          partialViolations.push({
            fd: { lhs: sub, rhs: subNonPrime },
            level: "2NF",
            reason: `{${sub.join(", ")}} is part of key (${key.join(", ")}) and determines non-prime ${subNonPrime.join(", ")}.`
          });
          break;
        }
      }
      if (partialViolations.length > 0) break;
    }
  }

  let highestForm = "BCNF";
  if (hasNonAtomicCell) {
    highestForm = "UNF";
  } else if (partialViolations.length > 0) {
    highestForm = "1NF";
  } else if (transitiveViolations.length > 0) {
    highestForm = "2NF";
  } else if (bcnfViolations.length > 0) {
    highestForm = "3NF";
  }

  const violations = [];
  if (hasNonAtomicCell) {
    violations.push({
      fd: null,
      level: "1NF",
      reason: "A cell holds multiple values (non-atomic). Split into one value per row first."
    });
  }
  violations.push(...partialViolations, ...transitiveViolations, ...bcnfViolations);

  return {
    highestForm,
    candidateKeys,
    primeAttrs,
    nonPrimeAttrs,
    partialViolations,
    transitiveViolations,
    bcnfViolations,
    violations
  };
}

/**
 * Runs the Chase test to determine if decomposing `attrs` into `relations` is lossless under `fds`.
 */
export function checkLosslessChase(attrs, relations, fds) {
  const covered = new Set();
  for (const rel of relations) {
    for (const a of rel) covered.add(a);
  }
  const missingAttrs = attrs.filter((a) => !covered.has(a));
  if (missingAttrs.length > 0 || relations.length === 0) {
    return {
      lossless: false,
      missingAttrs,
      matrix: [],
      steps: [
        `Decomposition drops attribute(s): ${missingAttrs.join(", ") || "all"}. Every attribute must belong to at least one table.`
      ]
    };
  }

  const m = relations.length;
  const n = attrs.length;
  const colIndex = new Map(attrs.map((a, idx) => [a, idx]));

  const matrix = relations.map((rel, rIdx) => {
    const relSet = new Set(rel);
    return attrs.map((a, cIdx) => (relSet.has(a) ? `a${cIdx + 1}` : `b${rIdx + 1},${cIdx + 1}`));
  });

  const isDistinguished = (val) => val.startsWith("a");
  const steps = [];
  let changed = true;
  let guard = 0;

  while (changed && guard < 100) {
    changed = false;
    guard++;
    for (const fd of fds) {
      const lhsCols = fd.lhs.map((a) => colIndex.get(a)).filter((idx) => idx !== undefined);
      const rhsCols = fd.rhs.map((a) => colIndex.get(a)).filter((idx) => idx !== undefined);
      if (lhsCols.length !== fd.lhs.length) continue;

      const groups = new Map();
      for (let r = 0; r < m; r++) {
        const key = lhsCols.map((c) => matrix[r][c]).join("|");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }

      for (const rows of groups.values()) {
        if (rows.length < 2) continue;
        for (const c of rhsCols) {
          const vals = rows.map((r) => matrix[r][c]);
          const target =
            vals.find((v) => isDistinguished(v)) ||
            [...vals].sort()[0];
          let updated = false;
          for (const r of rows) {
            if (matrix[r][c] !== target) {
              matrix[r][c] = target;
              updated = true;
              changed = true;
            }
          }
          if (updated) {
            steps.push(
              `Applied ${formatFd(fd)} across rows {${rows.map((r) => `R${r + 1}`).join(", ")}}: unified column ${attrs[c]} to ${target}.`
            );
          }
        }
      }
    }
  }

  const winningRowIndex = matrix.findIndex((row) => row.every((val) => isDistinguished(val)));
  const lossless = winningRowIndex >= 0;

  return {
    lossless,
    missingAttrs: [],
    winningRowIndex,
    matrix,
    steps
  };
}

/**
 * Checks whether a decomposition preserves all functional dependencies in `fds`
 * using the standard projection-closure test (does not require exponential F+ enumeration).
 */
export function checkDependencyPreservation(attrs, relations, fds) {
  const relSets = relations.map((rel) => new Set(rel));
  const preservedFds = [];
  const missingFds = [];

  for (const fd of fds) {
    const result = new Set(fd.lhs);
    let changed = true;
    while (changed) {
      changed = false;
      for (const relSet of relSets) {
        const inter = [...result].filter((a) => relSet.has(a));
        if (inter.length === 0) continue;
        const { closure } = computeClosureTrace(attrs, fds, inter);
        for (const a of closure) {
          if (relSet.has(a) && !result.has(a)) {
            result.add(a);
            changed = true;
          }
        }
      }
    }

    const ok = fd.rhs.every((a) => result.has(a));
    if (ok) {
      preservedFds.push(fd);
    } else {
      missingFds.push(fd);
    }
  }

  return {
    preserved: missingFds.length === 0,
    preservedFds,
    missingFds
  };
}

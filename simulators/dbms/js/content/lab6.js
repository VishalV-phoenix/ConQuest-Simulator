export const WIDE_TABLE_ANOMALIES = {
  relationName: "EmpDept",
  cols: ["EmpID", "EmpName", "DeptID", "DeptName"],
  fds: [
    { lhs: ["EmpID"], rhs: ["EmpName", "DeptID"] },
    { lhs: ["DeptID"], rhs: ["DeptName"] }
  ],
  initialRows: [
    { EmpID: 1, EmpName: "Ana", DeptID: "D1", DeptName: "Engineering" },
    { EmpID: 2, EmpName: "Ben", DeptID: "D1", DeptName: "Engineering" },
    { EmpID: 3, EmpName: "Cara", DeptID: "D2", DeptName: "Finance" }
  ],
  nonAtomicSample: "Engineering, R&D",
  recommendedSplit: [
    ["EmpID", "EmpName", "DeptID"],
    ["DeptID", "DeptName"]
  ]
};

export const NORMALIZATION_PRESETS = [
  {
    id: "empdept",
    name: "Employees & Departments",
    relationName: "EmpDept",
    attrs: WIDE_TABLE_ANOMALIES.cols,
    fds: WIDE_TABLE_ANOMALIES.fds,
    rows: WIDE_TABLE_ANOMALIES.initialRows,
    nonAtomicSample: WIDE_TABLE_ANOMALIES.nonAtomicSample,
    recommendedSplit: WIDE_TABLE_ANOMALIES.recommendedSplit,
    summary: "EmpID is the key, but DeptID -> DeptName creates a transitive dependency -> 2NF (violates 3NF)."
  },
  {
    id: "orders",
    name: "Customer Orders",
    relationName: "Orders",
    attrs: ["OrderID", "ProductID", "Qty", "ProductName"],
    fds: [
      { lhs: ["OrderID", "ProductID"], rhs: ["Qty"] },
      { lhs: ["ProductID"], rhs: ["ProductName"] }
    ],
    rows: [
      { OrderID: 101, ProductID: "P1", Qty: 2, ProductName: "Laptop" },
      { OrderID: 102, ProductID: "P1", Qty: 1, ProductName: "Laptop" },
      { OrderID: 103, ProductID: "P2", Qty: 4, ProductName: "Mouse" }
    ],
    nonAtomicSample: "Laptop, Sleeve",
    recommendedSplit: [
      ["OrderID", "ProductID", "Qty"],
      ["ProductID", "ProductName"]
    ],
    summary: "ProductName depends only on ProductID (part of key (OrderID, ProductID)) -> 1NF only."
  },
  {
    id: "chain",
    name: "R(A, B, C, D)",
    relationName: "R",
    attrs: ["A", "B", "C", "D"],
    fds: [
      { lhs: ["A"], rhs: ["B"] },
      { lhs: ["B"], rhs: ["C"] },
      { lhs: ["C"], rhs: ["D"] }
    ],
    rows: [
      { A: "a1", B: "b1", C: "c1", D: "d1" },
      { A: "a2", B: "b1", C: "c1", D: "d1" },
      { A: "a3", B: "b2", C: "c2", D: "d2" }
    ],
    nonAtomicSample: "b1, b2",
    recommendedSplit: [
      ["A", "B"],
      ["B", "C"],
      ["C", "D"]
    ],
    summary: "Key is {A}. Transitive chain A -> B -> C -> D passes 2NF but stops at 2NF (violates 3NF)."
  },
  {
    id: "teaching",
    name: "Course Assignments",
    relationName: "Teaching",
    attrs: ["Student", "Subject", "Teacher"],
    fds: [
      { lhs: ["Student", "Subject"], rhs: ["Teacher"] },
      { lhs: ["Teacher"], rhs: ["Subject"] }
    ],
    rows: [
      { Student: "Ana", Subject: "DBMS", Teacher: "Prof. Rao" },
      { Student: "Ben", Subject: "DBMS", Teacher: "Prof. Rao" },
      { Student: "Ana", Subject: "OS", Teacher: "Prof. Lin" }
    ],
    nonAtomicSample: "DBMS, OS",
    recommendedSplit: [
      ["Teacher", "Subject"],
      ["Student", "Teacher"]
    ],
    summary: "Teacher -> Subject has non-superkey LHS, but Subject is prime -> 3NF (not BCNF). BCNF split loses FD preservation."
  }
];

export const LAB6_CONTENT = {
  id: 6,
  title: "Normalization workbench",
  subtitle: "Find candidate keys with closure, spot normal form violations, and split tables without losing data.",
  concepts: [
    "functional-dependency",
    "closure",
    "candidate-key",
    "1nf",
    "2nf",
    "3nf",
    "bcnf",
    "lossless-join",
    "dependency-preserving"
  ],
  predict: {
    prompt: "EmpID is the candidate key of EmpDept. Why does DeptName still cause anomalies in this table?",
    options: [
      {
        id: "transitive",
        text: "DeptName depends on DeptID, not directly on EmpID (EmpID -> DeptID -> DeptName)",
        correct: true,
        feedback: "Correct. That transitive dependency violates {{3nf}}, repeating each department's name across every employee row."
      },
      {
        id: "non-unique",
        text: "EmpID is not unique across rows",
        correct: false,
        feedback: "EmpID+ covers all attributes, so EmpID uniquely identifies every employee row."
      },
      {
        id: "non-atomic",
        text: "DeptName holds comma-separated values",
        correct: false,
        feedback: "Every cell here already holds one atomic value, so 1NF holds."
      }
    ]
  },
  explain: {
    what:
      "{{functional-dependency|Functional dependencies}} capture table rules so {{candidate-key|candidate keys}} and normal forms ({{1nf}}, {{2nf}}, {{3nf}}, {{bcnf}}) can spot redundant facts.",
    why:
      "Wide tables repeat facts, causing update anomalies (change one copy, miss another), insertion anomalies (cannot add a department without an employee), and deletion anomalies.",
    how:
      "Compute {{closure|X+}} to find candidate keys, check whether every FD determinant is a superkey (BCNF) or RHS is prime (3NF), and verify splits for {{lossless-join}} (Chase test) and {{dependency-preserving|dependency preservation}}.",
    tradeoff:
      "Higher normal forms prevent more anomalies at the cost of more tables and joins. 3NF always guarantees lossless + dependency-preserving splits; BCNF guarantees lossless but can lose dependency preservation."
  }
};

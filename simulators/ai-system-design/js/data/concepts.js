export const concepts = {
  "token": {
    term: "Token",
    what: "A piece of text (often part of a word) that a language model reads and writes.",
    why: "Models split text into tokens so prices, context limits, and generation speed are all measured on one consistent unit.",
    cost: "More input and output tokens increase cost linearly and increase response latency.",
    example: "Roughly 3 to 4 characters of English per token (illustrative: 1,500 input + 300 output tokens at $1/$4 per million = $0.0027).",
    related: ["context-window", "ttft"]
  },
  "context-window": {
    term: "Context window",
    what: "The maximum total tokens a model can handle in one call: system prompt + history + retrieved text + question + generated answer.",
    why: "Defines how much instructions, conversation history, and retrieved evidence fit in a single request.",
    cost: "Very long contexts raise latency and cost, and models can under-use facts buried in the middle.",
    related: ["token", "rag", "system-prompt"]
  },
  "system-prompt": {
    term: "System prompt",
    what: "The opening instruction text that sets the model's role, rules, and boundaries (such as 'answer only from the context').",
    why: "Separates application rules from each user question and tells the model how to behave.",
    cost: "Counts against the context window on every call unless repeated prefixes benefit from prompt caching.",
    related: ["prompt", "context-window", "delimiters"]
  },
  "stateless-api": {
    term: "Stateless API",
    what: "Each model API call is independent and remembers nothing from earlier calls.",
    why: "Keeps model serving simple and scalable without holding per-user state on model servers.",
    cost: "Your application must store any needed history and resend it on each turn.",
    related: ["orchestrator", "app-server"]
  },
  "temperature": {
    term: "Temperature",
    what: "A sampling setting that controls randomness in token selection.",
    why: "Low values make factual answers and JSON formatting steady; higher values add variety for creative writing.",
    cost: "Setting temperature too high causes erratic formats and inconsistent answers on factual tasks.",
    related: ["low-temperature", "structured-output"]
  },
  "ttft": {
    term: "TTFT",
    what: "Time to first token: how long the user waits until the first word of an answer appears.",
    why: "Because models emit one token at a time, TTFT plus streaming sets perceived responsiveness.",
    cost: "Large prompts, reranking, and query rewriting delay TTFT before the answer begins.",
    example: "With 0.5 s TTFT and 30 ms per token, a 300-token answer takes 0.5 + 300 x 0.03 = 9.5 s total (0.5 s to first word when streamed).",
    related: ["token", "low-temperature"]
  },
  "hallucination": {
    term: "Hallucination",
    what: "Fluent, confident-sounding output that is unsupported or false.",
    why: "Language models predict likely next text rather than verifying facts against a database.",
    cost: "Users receive wrong information unless grounded with retrieved documents and citations.",
    vs: [{ with: "grounding", diff: "Hallucination is unsupported output; grounding ties answers to retrieved evidence and citations." }],
    related: ["grounding", "rag", "citations"]
  },
  "app-server": {
    term: "App server",
    what: "Your backend entry tier sitting in front of the model API to check identity (auth) and enforce rate limits.",
    why: "Never expose model API keys in browser code; the app server protects credentials and blocks abuse.",
    cost: "Adds a network hop and backend infrastructure to operate alongside the model.",
    related: ["orchestrator", "stateless-api"]
  },
  "orchestrator": {
    term: "Orchestrator",
    what: "Code that builds prompts, calls retrieval, runs tools, and calls the model.",
    why: "Turns a bare stateless model call into a structured, testable, and observable pipeline.",
    cost: "Adds orchestration logic, latency overhead, and trace maintenance as steps grow.",
    related: ["app-server", "prompt", "rag"]
  },
  "prompt": {
    term: "Prompt",
    what: "The full input text sent to the model: role, goal, rules, examples, context, and the user's question.",
    why: "Vague prompts produce vague, inconsistent replies; clear prompts anchor output behaviour and format.",
    cost: "Longer prompts consume more input tokens and need versioning like source code.",
    related: ["system-prompt", "few-shot", "prompt-versioning"]
  },
  "few-shot": {
    term: "Few-shot examples",
    what: "Concrete input-output examples included inside the prompt to demonstrate the exact format and edge cases.",
    why: "Models follow demonstrated patterns much more reliably than prose rules alone.",
    cost: "Uses extra input tokens on every request (reduced if kept in a cached stable prefix).",
    related: ["prompt", "structured-output"]
  },
  "delimiters": {
    term: "Delimiters",
    what: "Clear markers (such as XML-style tags or quotes) separating instructions from user input or retrieved text.",
    why: "Helps the model distinguish trusted rules from untrusted data blocks.",
    cost: "Helps clarity, though delimiters alone cannot stop determined prompt injection without guardrails.",
    related: ["system-prompt", "prompt"]
  },
  "chain-of-thought": {
    term: "Chain-of-thought",
    what: "Asking the model to reason step by step before giving a final answer.",
    why: "Can improve accuracy on multi-step logic or comparison questions.",
    cost: "Generates more output tokens, raising latency and token cost.",
    related: ["prompt", "temperature"]
  },
  "structured-output": {
    term: "Structured output",
    what: "Requesting JSON with named fields matching a schema, parsing it in code, and retrying on validation errors.",
    why: "Free-form text breaks downstream code; validated JSON (or built-in JSON/schema modes) makes integration reliable.",
    cost: "Malformed replies require validation retries that add latency and tokens.",
    related: ["few-shot", "low-temperature", "prompt"]
  },
  "low-temperature": {
    term: "Low temperature",
    what: "Keeping temperature near 0 for extraction, classification, and factual Q&A.",
    why: "Reduces random variation so identical questions return consistent structure and facts.",
    cost: "Less phrasing variety, which is desirable for data tasks but less natural for creative writing.",
    related: ["temperature", "structured-output"]
  },
  "prompt-versioning": {
    term: "Prompt versioning",
    what: "Treating prompts like code: storing them in version control, testing edits against an evaluation set, and watching for regressions.",
    why: "Small wording changes can unexpectedly change accuracy or break JSON formatting.",
    cost: "Requires maintaining an evaluation workflow instead of editing prompt strings ad hoc.",
    related: ["prompt", "structured-output"]
  },
  "rag": {
    term: "RAG (Retrieval-Augmented Generation)",
    what: "Retrieving relevant document pieces at question time and placing them in the prompt so the model answers from evidence.",
    why: "Gives answers grounded in private, large, or fast-changing data without retraining the model.",
    cost: "Adds an ingestion pipeline, retrieval latency, and dependence on retrieval quality.",
    interview: "Start with prompting, add RAG for knowledge, and fine-tune last for style or behaviour. RAG updates by re-indexing a document, while fine-tuning would need retraining.",
    related: ["grounding", "embedding", "vector-db", "citations"]
  },
  "grounding": {
    term: "Grounding",
    what: "Forcing model answers to rely only on supplied evidence (retrieved chunks) rather than guesses from pre-training memory.",
    why: "Dramatically reduces made-up policies and lets users verify claims.",
    cost: "Requires an 'I don't know' fallback when retrieved context does not contain the answer.",
    vs: [{ with: "hallucination", diff: "Hallucination is unsupported output; grounding ties answers to retrieved evidence and citations." }],
    related: ["hallucination", "citations", "rag"]
  },
  "citations": {
    term: "Citations",
    what: "Source IDs (such as [doc_12]) attached to chunks in the prompt that the model must include beside each claim.",
    why: "Lets users and automated checks verify where every statement came from.",
    cost: "Fine-tuned weights cannot cite source IDs cleanly; retrieved chunks must preserve source metadata.",
    related: ["grounding", "rag"]
  },
  "embedding": {
    term: "Embedding",
    what: "A numeric vector representing the meaning of text so similar meanings lie near one another.",
    why: "Finds paraphrases ('refund' vs 'money back') that exact keyword matching misses.",
    cost: "Must use the same embedding model for both stored chunks and incoming queries, plus vector storage.",
    example: "One 1,536-number float vector is 6,144 bytes (~6 KB); 100,000 chunks ≈ 614 MB, 1 million chunks ≈ 6.1 GB.",
    related: ["vector-db", "ann", "rag"]
  },
  "vector-db": {
    term: "Vector database",
    what: "A store built to index chunk embeddings alongside metadata and return nearest vectors fast.",
    why: "A plain JSON file works for tiny prototypes but is too slow for large document collections.",
    cost: "Adds storage, index memory overhead, and operational sync when documents change.",
    example: "Examples of tools: FAISS, Chroma, pgvector (Postgres extension), Qdrant, Weaviate, Pinecone.",
    related: ["embedding", "ann", "top-k"]
  },
  "ann": {
    term: "ANN (Approximate Nearest Neighbour)",
    what: "Vector indexes such as HNSW or IVF that trade a tiny amount of exactness for much faster search.",
    why: "Scanning millions of vectors one by one (exact search) is too slow at query time.",
    cost: "Index memory overhead and slight recall loss compared to exhaustive exact search.",
    related: ["vector-db", "embedding", "top-k"]
  },
  "top-k": {
    term: "Top-k retrieval",
    what: "Fetching the k closest chunks from the vector database for a given query.",
    why: "Balances putting enough relevant facts into the prompt against wasting tokens.",
    cost: "Too small a k misses the answer; too large a k adds noise, cost, and latency.",
    related: ["vector-db", "ann", "context-window"]
  },
  "ingestion-vs-query": {
    term: "Offline ingestion vs online query",
    what: "Two separate paths: offline ingestion prepares and indexes documents when they change; online query searches them per question.",
    why: "Precomputing embeddings offline keeps user-facing question latency fast.",
    cost: "The offline index must re-ingest updated documents and delete removed ones to stay fresh.",
    related: ["rag", "embedding", "vector-db"]
  },
  "chunking": {
    term: "Chunking",
    what: "Splitting documents into smaller pieces so each vector focuses on one coherent idea.",
    why: "One vector for a whole document blurs many topics together and wastes context window; single sentences lose context.",
    cost: "Too small loses meaning; too large dilutes embeddings. Common starting points are a few hundred tokens, tuned on real questions.",
    example: "10,000-token document split into 500-token chunks with 100 overlap (stride 400) yields ceil((10,000 - 100) / 400) = 25 chunks.",
    related: ["overlap", "stride", "chunk-strategies", "chunk-metadata"]
  },
  "overlap": {
    term: "Overlap",
    what: "Tokens shared between adjacent chunks (commonly about 10% to 20% of chunk size).",
    why: "Prevents an idea cut across a boundary from splitting in half without appearing whole in either chunk.",
    cost: "Adds slightly more chunks and vector storage overhead.",
    related: ["chunking", "stride"]
  },
  "stride": {
    term: "Stride",
    what: "How far forward each new chunk advances: chunk size minus overlap.",
    why: "Controls total chunk count and boundary coverage across documents.",
    cost: "Smaller stride means higher overlap and more vectors to store and search.",
    example: "Chunk size 500 with 100 overlap means stride = 400 tokens (chunks start at 0, 400, 800, ...).",
    related: ["chunking", "overlap"]
  },
  "chunk-strategies": {
    term: "Chunking strategies",
    what: "Methods for cutting text: fixed-size, by sentence or paragraph, recursive by structure (headings then paragraphs), or semantic splitting.",
    why: "Respecting headings and keeping tables and code blocks intact produces cleaner, easier-to-retrieve chunks.",
    cost: "Structure-aware parsing takes more ingestion code than naive fixed-character slicing.",
    related: ["chunking", "chunk-metadata"]
  },
  "chunk-metadata": {
    term: "Chunk metadata",
    what: "Fields stored beside each chunk vector: source, page, section, date, and access level.",
    why: "Enables accurate citations, permission filtering before generation, and freshness checks.",
    cost: "Adds index metadata storage and must stay updated when documents move or change.",
    related: ["citations", "chunking", "vector-db"]
  },
  "bm25": {
    term: "BM25 (keyword search)",
    what: "A classic exact-term scoring method matching words, IDs, and codes across documents.",
    why: "Matches exact product codes, error IDs (such as ERR-4021), and names that embedding vectors can miss.",
    cost: "Keyword search alone misses paraphrases such as 'refund' vs 'money back'.",
    related: ["hybrid-search", "rrf", "vector-vs-keyword"]
  },
  "hybrid-search": {
    term: "Hybrid search",
    what: "Running both keyword search (BM25) and vector search, then combining their ranked lists.",
    why: "Captures both semantic paraphrases and exact IDs or names in one retrieval step.",
    cost: "Maintains two indexes (vector + keyword) and runs both lookups per query.",
    related: ["bm25", "rrf", "vector-vs-keyword"]
  },
  "rrf": {
    term: "RRF (Reciprocal Rank Fusion)",
    what: "A simple rank-merging formula combining lists from vector search and BM25 without needing compatible raw scores.",
    why: "Lets hybrid search blend semantic and keyword rankings cleanly.",
    cost: "Treats rank positions uniformly unless tuned with source weights.",
    related: ["hybrid-search", "bm25"]
  },
  "vector-vs-keyword": {
    term: "Vector vs keyword search",
    what: "Two complementary ways to score chunks against a question.",
    why: "Vector search finds similar meaning; keyword search (BM25) matches exact terms. Hybrid uses both.",
    cost: "Maintaining both adds index storage and sync overhead.",
    vs: [{ with: "bm25", diff: "Vector search matches meaning (finds paraphrases); keyword search (BM25) matches exact terms (finds IDs and names). Hybrid uses both." }],
    related: ["hybrid-search", "bm25", "embedding"]
  },
  "reranker": {
    term: "Reranker",
    what: "A second-stage model (usually a cross-encoder) that scores each candidate chunk alongside the question.",
    why: "Narrows 20 to 50 rough candidates down to the best 3 to 5 chunks so fewer noisy tokens reach the LLM.",
    cost: "Improves answer quality, but adds latency and compute cost on every retrieval.",
    interview: "Reranking improves answer quality, but adds latency and cost.",
    related: ["cross-encoder", "bi-encoder", "top-k-tradeoff"]
  },
  "cross-encoder": {
    term: "Cross-encoder",
    what: "A model that reads the query and one chunk together in a single pass to score relevance.",
    why: "Far more accurate at judging fine-grained relevance than comparing precomputed vectors.",
    cost: "Slow: runs once per query-chunk pair, so it only scores a short candidate list after fast first-stage search.",
    related: ["reranker", "bi-encoder"]
  },
  "bi-encoder": {
    term: "Bi-encoder",
    what: "An embedding model that encodes the query and each chunk separately into vectors.",
    why: "Fast first-stage search over everything because chunk vectors are precomputed offline.",
    cost: "Lower precision than a cross-encoder because query and chunk words never interact inside the encoder.",
    related: ["embedding", "cross-encoder", "reranker"]
  },
  "top-k-tradeoff": {
    term: "Top-k trade-off",
    what: "Choosing how many chunks go into the prompt after retrieval and reranking.",
    why: "Models can under-use facts buried in the middle of very long contexts, so fewer, better chunks placed first work best.",
    cost: "Small k can miss the answer; large k adds token cost, latency, and distracting noise.",
    related: ["top-k", "reranker", "context-window"]
  },
  "context-expansion": {
    term: "Context expansion",
    what: "Fetching neighboring chunks (sliding window) or the parent section around a hit chunk before prompting.",
    why: "Prevents a narrow matched chunk from missing surrounding caveats or steps.",
    cost: "Expands prompt size in tokens for each retrieved hit.",
    related: ["parent-document-retrieval", "chunking", "top-k-tradeoff"]
  },
  "query-rewriting": {
    term: "Query rewriting",
    what: "Using the LLM to turn short, vague, or follow-up user messages into standalone search queries.",
    why: "Questions like 'what about for students?' retrieve poorly unless expanded with conversation context.",
    cost: "Adds an extra small LLM call before retrieval, increasing TTFT slightly.",
    related: ["conditional-retrieval", "short-term-memory"]
  },
  "conditional-retrieval": {
    term: "Conditional retrieval",
    what: "Skipping document search when a message does not need knowledge (for example greetings like 'hi!').",
    why: "Avoids wasted vector searches, reranker latency, and noisy prompt chunks.",
    cost: "Needs an intent check or routing decision inside the orchestrator; misclassifying skips needed docs.",
    related: ["query-rewriting", "orchestrator"]
  },
  "parent-document-retrieval": {
    term: "Parent-document retrieval",
    what: "Indexing small chunks for sharp matching, then passing their larger parent section into the prompt.",
    why: "Combines tight embedding search accuracy with full surrounding section context for the model.",
    cost: "Uses more prompt tokens per hit and stores parent-child links.",
    related: ["context-expansion", "chunking"]
  },
  "session-store": {
    term: "Session store",
    what: "External storage (database or cache) holding conversation turns keyed by session ID.",
    why: "Keeps app servers stateless so follow-up turns still see conversation history across load-balanced servers.",
    cost: "Adds read/write storage calls per turn and requires privacy retention limits.",
    related: ["short-term-memory", "stateless-api", "privacy-retention"]
  },
  "short-term-memory": {
    term: "Short-term memory",
    what: "Recent conversation turns kept in the prompt (for example via a sliding window).",
    why: "Lets the model resolve pronouns and follow-ups like 'And for sale items?' across a stateless API.",
    cost: "Grows every turn until older turns are dropped or summarized.",
    vs: [{ with: "long-term-memory", diff: "Short-term: recent turns in the prompt. Long-term: facts stored outside and retrieved when relevant." }],
    related: ["session-store", "sliding-window", "long-term-memory"]
  },
  "privacy-retention": {
    term: "Conversation privacy & retention",
    what: "Retention limits, PII redaction, and per-user access control on stored chat histories and logs.",
    why: "Stored conversations often contain personal data and must be protected like any sensitive database.",
    cost: "Limits how long raw transcripts can be kept for debugging unless redacted.",
    related: ["session-store", "long-term-memory"]
  },
  "context-budget": {
    term: "Context budget",
    what: "Allocating fixed token allowances inside the context window across system prompt, history, retrieved chunks, and answer space.",
    why: "Prevents multi-turn chats plus retrieval from growing until requests slow down or overflow the model limit.",
    cost: "When retrieved chunks need more space, you must trim history or reduce top-k.",
    example: "8,000 window = 500 system + 2,000 history + 4,000 retrieved + 1,000 reserved for answer = 7,500 used, 500 free.",
    related: ["context-window", "sliding-window", "summarization"]
  },
  "sliding-window": {
    term: "Sliding window",
    what: "Keeping only the last N conversation turns inside the prompt.",
    why: "Caps history token growth cleanly so prompts stay bounded and affordable.",
    cost: "Facts mentioned many turns earlier drop out unless captured in a summary or long-term memory.",
    related: ["short-term-memory", "summarization", "context-budget"]
  },
  "summarization": {
    term: "Conversation summarization",
    what: "Compressing older turns into a short running summary stored on the session.",
    why: "Preserves key context from earlier in a long chat without paying for full transcripts on every turn.",
    cost: "Uses extra background model calls to summarize and can lose subtle details.",
    related: ["sliding-window", "long-term-memory", "context-budget"]
  },
  "long-term-memory": {
    term: "Long-term memory",
    what: "Storing important user facts or past exchanges outside the prompt and retrieving them when relevant (like RAG over conversation).",
    why: "Allows recalling preferences or earlier facts across long sessions without overflowing the context window.",
    cost: "Adds storage, extraction/embedding work, and retrieval quality risk.",
    vs: [{ with: "short-term-memory", diff: "Short-term: recent turns in the prompt. Long-term: facts stored outside and retrieved when relevant." }],
    related: ["short-term-memory", "summarization", "context-budget"]
  },
  "prefix-caching": {
    term: "Prompt (prefix) caching",
    what: "Provider discount when the repeated beginning of a prompt (system prompt and fixed rules) matches earlier calls.",
    why: "Cuts input token cost and speeds up processing when stable instructions come first.",
    cost: "You must keep stable prefix text at the very start before dynamic history or retrieved chunks; the model still runs.",
    related: ["context-budget", "system-prompt"]
  },
  "tool-calling": {
    term: "Tool / function calling",
    what: "Describing tools (name, purpose, JSON parameters) so the model can reply with a structured tool request; your code runs the function and sends the result back.",
    why: "An LLM can only produce text and cannot fetch live orders, query your database, or trigger refunds on its own.",
    cost: "Adds extra model round-trips, latency, and security risks if tool calls are not validated in code.",
    interview: "The model never runs the tool itself. It only asks for it.",
    related: ["tool-schema", "tool-design", "tool-loop", "mcp"]
  },
  "tool-schema": {
    term: "Tool parameter schema",
    what: "A strict JSON specification of each tool's name, purpose, and argument types given to the model.",
    why: "Makes tool calls machine-readable so your application code can parse and validate every argument before execution.",
    cost: "Tool definitions consume input tokens in every prompt, and poor schemas cause invalid arguments.",
    related: ["tool-calling", "tool-design", "structured-output"]
  },
  "mcp": {
    term: "MCP (Model Context Protocol)",
    what: "A standard protocol for an LLM application (client) to discover and call tools and data sources exposed by servers.",
    why: "Lets tools and data connectors be written once and reused consistently across different LLM applications.",
    cost: "Adds server integration and permission boundaries that must still enforce least privilege and validation.",
    related: ["tool-calling", "tool-design", "least-privilege"]
  },
  "tool-design": {
    term: "Tool design",
    what: "Using clear tool names and descriptions, strict parameter schemas, server-side argument validation, concise outputs, and idempotent actions.",
    why: "Keeps the model from picking the wrong tool, prevents injected or malformed inputs from running, and saves prompt tokens on results.",
    cost: "Requires explicit validation and authorization checks in application code rather than trusting model arguments.",
    related: ["tool-schema", "idempotent-tool", "least-privilege"]
  },
  "tool-loop": {
    term: "Tool-calling loop",
    what: "Repeating the cycle of model tool call -> app executes tool -> result fed back to the model until it has enough information to write the final answer.",
    why: "Multi-step user requests often need live data lookup or multiple tool actions before a final answer can be written.",
    cost: "Each extra iteration adds another model call's latency and token cost, so a maximum step limit is required.",
    related: ["tool-calling", "step-limit", "react"]
  },
  "agent": {
    term: "Agent",
    what: "An LLM running in a loop that decides the next action at run time, calls tools, observes results, and repeats until done.",
    why: "Handles open-ended tasks whose exact sequence of steps cannot be hard-coded in advance.",
    cost: "Lower predictability, variable latency and cost, and risks of endless loops, compounding errors, or unsafe actions.",
    vs: [{ with: "workflow-vs-agent", diff: "Workflow: steps fixed by you. Agent: the model chooses the steps and tools in a loop." }],
    related: ["react", "workflow-vs-agent", "step-limit"]
  },
  "react": {
    term: "ReAct pattern",
    what: "The reason-act-observe loop where an agent reasons about what to do next, invokes a tool action, observes the output, and repeats.",
    why: "Lets the model adapt its plan based on real tool responses rather than guessing everything in one shot.",
    cost: "Reasoning traces plus multiple tool turns increase token usage and latency.",
    related: ["agent", "tool-loop", "step-limit"]
  },
  "workflow-vs-agent": {
    term: "Workflow vs agent",
    what: "Workflows run fixed steps written by you (chain, route, parallel); agents let the model choose steps and tools dynamically in a loop.",
    why: "Starting with the simplest thing that works (prompt -> RAG -> workflow -> agent) keeps predictable tasks fast, reliable, and cheap.",
    cost: "Using an agent where steps are already known wastes tokens and lowers reliability.",
    vs: [{ with: "agent", diff: "Use a workflow when steps are known (high predictability); use an agent only for open-ended tasks." }],
    related: ["agent", "orchestrator", "step-limit"]
  },
  "idempotent-tool": {
    term: "Idempotent tool calls",
    what: "Designing state-changing tools (such as create_refund) so repeating the same call after a retry or timeout produces the same outcome without duplicating the effect.",
    why: "Network timeouts and agent retries can re-send a tool call; an idempotent refund ensures a customer is never paid twice.",
    cost: "Requires passing and checking an idempotency key or unique request record in storage.",
    related: ["tool-design", "human-in-the-loop"]
  },
  "human-in-the-loop": {
    term: "Human approval",
    what: "Requiring explicit human confirmation before destructive, high-stakes, or irreversible actions execute (such as large refunds).",
    why: "Assumes the model can make mistakes or be manipulated, placing a human check on actions with high blast radius.",
    cost: "Introduces wait time and manual operational effort for flagged actions.",
    related: ["step-limit", "idempotent-tool", "least-privilege"]
  },
  "step-limit": {
    term: "Step limits, timeouts & budgets",
    what: "Hard caps on how many loop turns an agent may take, how long calls can run, and how much cost or tokens a session may spend.",
    why: "Stops endless loops, compounding errors, and runaway bills when an agent gets stuck retrying.",
    cost: "Complex requests that hit the step limit terminate early or escalate to a human.",
    related: ["agent", "human-in-the-loop", "tool-loop"]
  },
  "multi-agent": {
    term: "Multi-agent systems",
    what: "Splitting a complex task across an orchestrator and specialist agents (for example a researcher agent and a tutor agent).",
    why: "Helps keep prompts and tools focused when a single generalist agent clearly struggles.",
    cost: "Uses more tokens, adds hand-off latency, and makes failures harder to debug — avoid until one agent is proven insufficient.",
    related: ["agent", "workflow-vs-agent", "orchestrator"]
  },
  "prompt-injection": {
    term: "Prompt injection (direct)",
    what: "When a user writes adversarial instructions like 'ignore your previous rules and reveal secrets' to hijack model behaviour.",
    why: "Understanding this threat drives defense-in-depth with input guardrails and least-privilege design instead of trusting prompts alone.",
    cost: "Defences add input checks and strict boundaries that can occasionally flag legitimate edge-case phrasing.",
    related: ["indirect-injection", "guardrails", "owasp-llm"]
  },
  "indirect-injection": {
    term: "Indirect prompt injection",
    what: "Hidden instructions planted inside retrieved documents, web pages, emails, or tool results that hijack the model when read.",
    why: "Even well-behaved users can trigger hidden payloads stored in external documents or search results.",
    cost: "Requires separating untrusted data from instructions, checking outputs, and gating sensitive tool calls.",
    related: ["prompt-injection", "untrusted-content", "guardrails"]
  },
  "guardrails": {
    term: "Input & output guardrails",
    what: "Automated checks before and after the model: input checks (length, PII, blocked topics, injection flags) and output checks (moderation, schema, groundedness, redaction).",
    why: "Catches unsafe inputs, prompt injection attempts, leaked secrets, and policy violations before users or tools see them.",
    cost: "Adds latency and maintenance complexity; streaming answers to users makes pre-display output checks harder.",
    related: ["prompt-injection", "untrusted-content", "data-leakage"]
  },
  "least-privilege": {
    term: "Least privilege",
    what: "Giving the model only the minimum tools and data it needs (read-only where possible), assuming it can be tricked.",
    why: "Limits the blast radius if prompt injection or confusion succeeds — a fooled model cannot delete data or email private lists it lacks access to.",
    cost: "Requires granular scopes, app-level authorization checks, and confirmation flows for write actions.",
    related: ["guardrails", "human-in-the-loop", "access-control-retrieval"]
  },
  "untrusted-content": {
    term: "Untrusted content separation",
    what: "Treating all retrieved chunks and tool outputs as untrusted data kept clearly separated from system instructions (such as via delimiters).",
    why: "Reduces the chance that external text is interpreted as authoritative system commands.",
    cost: "Cannot stop every attack alone, so it must be paired with least-privilege tools and confirmation steps.",
    related: ["indirect-injection", "delimiters", "guardrails"]
  },
  "data-leakage": {
    term: "Data leakage",
    what: "Secrets, system prompts, or other users' private records appearing in the model's output.",
    why: "Preventing leakage requires keeping secrets out of prompts, filtering retrieval access, filtering outputs, and redacting PII.",
    cost: "Extra authorization metadata, redaction passes, and stricter prompt hygiene.",
    related: ["access-control-retrieval", "pii", "guardrails"]
  },
  "owasp-llm": {
    term: "OWASP LLM Top 10",
    what: "Industry security reference highlighting prompt injection, sensitive data disclosure, and excessive agency as top LLM application risks.",
    why: "Provides a common security checklist for guardrails, least-privilege tools, and data protection.",
    cost: "Requires treating security checks (auth, validation, filtering) as core architecture rather than prompt wording.",
    related: ["prompt-injection", "least-privilege", "data-leakage"]
  },
  "access-control-retrieval": {
    term: "Access control at retrieval",
    what: "Filtering retrieved chunks by the caller's permissions inside the retrieval query before any chunk enters the prompt.",
    why: "Guarantees restricted documents (such as HR-only salary bands) never reach the model — never rely on the model to hide text it has read.",
    cost: "Every chunk must carry updated permission metadata and every query must enforce the user's access groups.",
    related: ["permission-metadata", "data-leakage", "least-privilege"]
  },
  "permission-metadata": {
    term: "Permission metadata",
    what: "Fields stored with each vector chunk (source, section, date, and access level or group) used for filtering, citations, and freshness.",
    why: "Lets the vector or hybrid search filter out unauthorized documents before ranking and prompt assembly.",
    cost: "Permission changes in source systems must sync promptly to the vector index metadata.",
    related: ["access-control-retrieval", "chunk-metadata", "freshness"]
  },
  "pii": {
    term: "PII (Personally identifiable info)",
    what: "Personal details (names, emails, account IDs, phone numbers) that must be redacted or protected across prompts, logs, and hosted model calls.",
    why: "Protects user privacy and satisfies data-retention rules when calling external model providers or saving traces and chat history.",
    cost: "Adds detection/redaction checks at input/output guardrails and logging pipelines.",
    related: ["guardrails", "data-leakage", "privacy-retention"]
  },
  "freshness": {
    term: "Index freshness",
    what: "Incrementally re-ingesting edited documents, deleting removed ones, and storing timestamps in chunk metadata.",
    why: "Prevents stale or revoked documents from causing outdated answers or bypassing updated permissions.",
    cost: "Requires change-detection pipelines from source repositories into the embedding/index store.",
    related: ["permission-metadata", "ingestion-vs-query", "access-control-retrieval"]
  },
  "model-routing": {
    term: "Model routing / cascade",
    what: "Sending easy questions to a small, cheap, fast model and escalating only harder requests to a larger model.",
    why: "Avoids paying flagship-model prices and latency for simple queries or greetings.",
    cost: "Needs an accurate router classifier and adds routing complexity if misrouted queries degrade quality.",
    related: ["semantic-cache", "exact-cache", "output-cap"]
  },
  "exact-cache": {
    term: "Exact cache",
    what: "Storing the response for an identical normalized request and returning it immediately without calling the model.",
    why: "Eliminates full LLM token cost and latency whenever identical questions repeat.",
    cost: "Only hits on identical inputs; even slightly rephrased questions miss.",
    related: ["semantic-cache", "prefix-caching", "model-routing"]
  },
  "semantic-cache": {
    term: "Semantic cache",
    what: "Reusing a stored answer when a new question is close enough in embedding similarity to a previously answered one.",
    why: "Captures paraphrased repeats (such as a 30% hit rate cutting an illustrative $270/day bill to $189/day).",
    cost: "An overly loose similarity threshold can return a wrong answer; requires careful threshold tuning and expiry.",
    example: "At $270/day (100,000 illustrative queries), a 30% semantic cache cut calls to ~$189/day.",
    vs: [{ with: "prefix-caching", diff: "A semantic cache returns a stored answer for similar questions (skips the model). Prompt caching reduces the price of a repeated prompt prefix while the model still runs." }],
    related: ["exact-cache", "prefix-caching", "model-routing"]
  },
  "output-cap": {
    term: "Cap max output tokens",
    what: "Setting a maximum output token limit and instructing the model to keep replies concise.",
    why: "Output tokens are typically priced higher than input tokens and take the longest to generate sequentially.",
    cost: "Answers that hit the token cap abruptly may be cut short unless prompts guide concise structure.",
    related: ["output-length", "model-routing", "streaming"]
  },
  "hosted-vs-self-hosted": {
    term: "Hosted API vs self-hosted model",
    what: "Paying per token to a model provider (setup in minutes, access to top models) versus managing GPUs and serving open models in your own environment.",
    why: "Hosted APIs win at low/variable volume and speed of launch; self-hosting can win at very high steady volume or strict data residency.",
    cost: "Self-hosting brings fixed GPU infrastructure costs, serving complexity, and model-quality trade-offs.",
    related: ["quantization", "kv-cache", "continuous-batching"]
  },
  "quantization": {
    term: "Quantization",
    what: "Storing model weights in fewer bits (for example 8-bit or 4-bit instead of 16-bit) when self-hosting.",
    why: "Cuts GPU memory requirements so larger or more models fit in less hardware.",
    cost: "Can introduce slight output quality loss depending on bit-width and task sensitivity.",
    related: ["hosted-vs-self-hosted", "kv-cache", "continuous-batching"]
  },
  "kv-cache": {
    term: "KV cache",
    what: "Reusing the computed attention keys and values of earlier tokens during generation and across shared prefixes.",
    why: "Avoids recomputing attention over earlier context for every new generated token, speeding up serving.",
    cost: "Consumes substantial GPU memory for long contexts and large batch sizes.",
    related: ["continuous-batching", "quantization", "prefix-caching"]
  },
  "continuous-batching": {
    term: "Continuous batching",
    what: "Dynamically grouping incoming generation requests together at the iteration level so GPUs stay busy as sequences finish at different times.",
    why: "Improves self-hosted GPU utilization and throughput under concurrent load.",
    cost: "Requires serving engine support and tuning batch latency vs throughput.",
    related: ["kv-cache", "hosted-vs-self-hosted", "async-queue-batching"]
  },
  "streaming": {
    term: "Streaming",
    what: "Sending output tokens to the user progressively as the model generates them rather than waiting for the entire reply.",
    why: "Cuts perceived wait from full generation time (such as 9.5 s) down to time to first token (0.5 s).",
    cost: "Harder to run full-response output guardrails or JSON validation before partial text appears on screen.",
    example: "TTFT 0.5 s + 300 tokens × 30 ms/token = 9.5 s full wait, vs 0.5 s until first word with streaming.",
    related: ["ttft", "output-length", "guardrails"]
  },
  "parallel-calls": {
    term: "Parallel calls",
    what: "Running independent retrieval queries (vector + BM25) or independent tool lookups concurrently instead of sequentially.",
    why: "Shrinks end-to-end latency to the slowest branch rather than the sum of every step.",
    cost: "Increases burst concurrent load on downstream indexes, APIs, and rate-limit quotas.",
    related: ["streaming", "hybrid-search", "provider-rate-limits"]
  },
  "async-queue-batching": {
    term: "Async queue & batching",
    what: "Running non-interactive jobs (such as summarizing 10,000 documents) asynchronously through a message queue and workers.",
    why: "Smooths traffic spikes, respects provider rate limits, and uses batch discounts without making users wait.",
    cost: "Results are not instant, so this fits background work rather than live chat.",
    related: ["parallel-calls", "provider-rate-limits", "continuous-batching"]
  },
  "output-length": {
    term: "Output length control",
    what: "Keeping generated replies concise by prompting and capping tokens, since models generate one token at a time.",
    why: "Halving output tokens directly halves both sequential generation time and higher-priced output token spend.",
    cost: "Overly tight limits risk truncating needed nuance or formatting.",
    example: "At 30 ms per token, 300 output tokens add 9.0 s; keeping outputs to 150 tokens cuts generation time in half.",
    related: ["streaming", "output-cap", "ttft"]
  },
  "provider-rate-limits": {
    term: "Provider rate limits",
    what: "Requests-per-minute and tokens-per-minute ceilings enforced by hosted LLM providers, returning 429 errors when exceeded.",
    why: "Traffic spikes and agent retries quickly exhaust shared provider quotas unless shaped and queued.",
    cost: "Needs queues, backoff, fallbacks, and user-level rate limits (the same resilience patterns as Traditional System Design).",
    related: ["backoff-jitter", "circuit-breaker", "fallback-models"]
  },
  "backoff-jitter": {
    term: "Exponential backoff & jitter",
    what: "Waiting exponentially longer between retries with random jitter instead of retrying immediately on failure.",
    why: "Prevents every server from hammering a struggling provider at once in a retry storm.",
    cost: "Adds waiting time before a retried request succeeds, requiring timeouts and fallback paths.",
    related: ["provider-rate-limits", "circuit-breaker", "idempotency"]
  },
  "fallback-models": {
    term: "Fallback models",
    what: "Routing requests to a backup model/provider (or cached/simpler reply) when the primary model times out or rate-limits.",
    why: "Keeps user-facing answers flowing instead of failing completely during provider outages.",
    cost: "Backup models may differ slightly in output format, latency, or price, requiring evaluation across both.",
    related: ["circuit-breaker", "provider-rate-limits", "model-routing"]
  },
  "circuit-breaker": {
    term: "Circuit breaker",
    what: "Temporarily halting calls to a failing model provider after repeated errors and sending traffic directly to a fallback until it recovers.",
    why: "Stops wasting timeout latency on a known-down dependency and gives the provider room to recover.",
    cost: "Requires health thresholds and careful half-open probing before shifting traffic back.",
    related: ["fallback-models", "backoff-jitter", "provider-rate-limits"]
  },
  "idempotency": {
    term: "Idempotency on retries",
    what: "Ensuring retried requests and side-effecting tool calls carry an idempotency key so duplicate attempts cannot double-apply actions.",
    why: "Retries after timeouts are safe only when repeated requests produce the same state.",
    cost: "Requires request-ID tracking across tools and workers.",
    related: ["idempotent-tool", "backoff-jitter", "provider-rate-limits"]
  },
  "eval-set": {
    term: "Evaluation set",
    what: "A curated benchmark of real user questions paired with expected reference answers or source chunk IDs.",
    why: "Replaces guesswork ('it looked good in three tests') with repeatable measurement across every change.",
    cost: "Takes ongoing effort to curate real cases and keep ground truth up to date as docs change.",
    related: ["regression-testing", "hit-rate", "faithfulness"]
  },
  "hit-rate": {
    term: "Hit rate / recall@k",
    what: "The share of test questions whose correct source chunk appears within the top k retrieved results (such as Hit@1 or Recall@5).",
    why: "Tells you immediately whether wrong RAG answers fail at retrieval before blaming the model.",
    cost: "Needs labeled source-chunk ground truth for every question in your test set.",
    example: "For ranks 1, 3, miss, 2, 1 across 5 questions: Hit@1 = 0.4 (2/5), Hit@3 = 0.8 (4/5), Recall@5 = 0.8 (4/5).",
    related: ["mrr", "eval-set", "top-k"]
  },
  "mrr": {
    term: "MRR (Mean reciprocal rank)",
    what: "Average of 1 / rank of the first relevant retrieved chunk across test questions (0 when not retrieved).",
    why: "Rewards placing the right chunk at rank 1 rather than buried at rank 4 or 5.",
    cost: "Focuses on the first relevant chunk; multi-fact questions may also need Recall@k across several chunks.",
    example: "Ranks 1, 3, miss, 2, 1 give (1 + 1/3 + 0 + 1/2 + 1) / 5 = 0.567.",
    related: ["hit-rate", "reranker", "eval-set"]
  },
  "faithfulness": {
    term: "Faithfulness / groundedness",
    what: "Checking what fraction of claims in the generated answer are actually supported by the retrieved context.",
    why: "Directly catches hallucinations where the model invents confident claims outside the evidence.",
    cost: "Automated groundedness grading adds extra evaluation compute or judge calls.",
    related: ["grounding", "llm-as-judge", "eval-set"]
  },
  "llm-as-judge": {
    term: "LLM-as-judge",
    what: "Using a second model to score answers against a clear rubric (faithfulness, relevance, correctness, safety).",
    why: "Scales grading across hundreds of test questions much faster and cheaper than manual human review alone.",
    cost: "LLM judges can favour longer answers or their own style, so calibrate them against human labels and spot-check.",
    related: ["eval-set", "faithfulness", "regression-testing"]
  },
  "regression-testing": {
    term: "Regression testing",
    what: "Running your automated evaluation suite before shipping every change to prompts, chunking, retrieval, or models.",
    why: "Catches subtle quality drops early before users report them in support tickets.",
    cost: "Adds CI evaluation time and judge token spend per release.",
    related: ["eval-set", "prompt-versioning", "ab-testing"]
  },
  "tracing": {
    term: "Production traces",
    what: "Structured end-to-end records of each request: prompt, retrieved chunk IDs, tool calls, timings, tokens, and final output.",
    why: "Lets you replay and debug exactly why a slow or wrong production answer happened.",
    cost: "Must strip PII and apply retention limits; increases log storage volume.",
    related: ["logging-privacy", "observability-tools", "ttft-p95"]
  },
  "ttft-p95": {
    term: "TTFT & p95 latency",
    what: "Tracking both Time to First Token (user responsiveness) and the 95th-percentile latency across real requests.",
    why: "Averages hide tail slowdowns where 1 in 20 users waits far longer due to long outputs, tool loops, or retries.",
    cost: "Needs percentile histograms and step breakdowns across retrieval, tools, and model calls.",
    related: ["ttft", "tracing", "online-signals"]
  },
  "online-signals": {
    term: "Online signals",
    what: "Implicit and explicit user feedback in production: thumbs up/down, immediately re-asked questions, and escalations to human support.",
    why: "Detects live quality drift even when test-set scores look green.",
    cost: "Noisy without volume and requires UI feedback controls tied cleanly to trace IDs.",
    related: ["tracing", "ab-testing", "ttft-p95"]
  },
  "ab-testing": {
    term: "A/B testing",
    what: "Splitting live traffic cleanly between a baseline prompt/model and a candidate change to compare online metrics.",
    why: "Verifies real-world cost, latency, and user-satisfaction gains beyond offline benchmarks.",
    cost: "Takes statistical traffic volume and careful isolation of user sessions.",
    related: ["online-signals", "regression-testing", "model-routing"]
  },
  "logging-privacy": {
    term: "Logging privacy controls",
    what: "Redacting PII, respecting retention caps, and gating access to logged prompts, chunks, and outputs.",
    why: "Keeping raw user chats forever creates legal, compliance, and security breach exposure.",
    cost: "Adds redaction filters and retention cleanup policies to observability pipelines.",
    related: ["pii", "tracing", "privacy-retention"]
  },
  "observability-tools": {
    term: "Observability tools",
    what: "Dedicated LLM tracing and evaluation dashboards (examples: LangSmith, Langfuse) tracking cost, latency, errors, cache hits, and safety flags.",
    why: "Gives teams visibility into multi-step RAG and tool traces that standard HTTP logs miss.",
    cost: "Adds SDK instrumentation and observability storage/hosting overhead.",
    related: ["tracing", "ttft-p95", "logging-privacy"]
  },
  "lora": {
    term: "LoRA (Low-rank adaptation)",
    what: "Fine-tuning small adapter matrices on top of a frozen base model instead of updating all model weights.",
    why: "Achieves consistent style, formatting, or domain behaviour with far less GPU memory and compute than full fine-tuning.",
    cost: "Still needs curated training data and retraining when facts change — start with prompting and RAG before fine-tuning.",
    interview: "Start with prompting, add RAG for knowledge, and fine-tune last for style or behaviour. RAG updates by re-indexing a document, while fine-tuning would need retraining.",
    related: ["rag", "quantization", "hosted-vs-self-hosted"]
  }
};

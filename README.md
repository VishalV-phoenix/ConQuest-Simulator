# ConQuest Simulator

Interactive browser simulators for learning **Traditional System Design**, **AI System Design**, and **DBMS** by watching systems break, choosing the fix, and exploring the concepts.

- **Traditional System Design** (`/simulators/system-design/`): 13 progressive stages from a single server to load balancing, replication, caching, sharding, consistent hashing, queues, idempotency, rate limiting, circuit breakers, and CDNs.
- **AI System Design** (`/simulators/ai-system-design/`): 18 stages covering prompting, RAG pipelines, chunking, embeddings, hybrid search, reranking, memory budgeting, tools/agents, guardrails, semantic caching, latency/streaming, and evaluation, plus interactive mini-labs.
- **DBMS** (`/simulators/dbms/`): 6 interactive labs covering ACID & crashes, isolation levels, serializability & recoverability, 2PL & deadlocks, WAL/ARIES recovery, and functional dependencies / normalization.

## Running locally

Plain HTML, CSS, and vanilla ES modules with no build step or runtime dependencies. ES modules require serving over HTTP rather than `file://`:

```sh
python -m http.server 4173 --bind 127.0.0.1
```

Then open `http://127.0.0.1:4173/`.

## Testing

Requires Node.js 22.15+ (or Node 24) and Python 3:

```sh
npm ci
npm run test:unit
npx playwright install chromium
npm run test:e2e
```

Or run both suites together:

```sh
npm test
```

## Privacy

ConQuest Simulator runs 100% locally in your browser with no user accounts, backend servers, analytics, or third-party trackers. Your theme choice and simulator progress are stored only in `localStorage` on your device (`cq.theme`, `cq.sd.*`, `cq.ai.*`, `cq.dbms.*`).

## Deployment

- Static hosting configuration for Vercel is in `vercel.json` and `.vercelignore`.
- Before pointing a production domain at the site, complete the domain-specific `<SITE_URL>` tags (`canonical`, `og:url`, `og:image`, `twitter:image`), `robots.txt`, and `sitemap.xml` listed in `DEPLOY.md`.

## Feedback

Found a bug or want to suggest a stage? [Email](mailto:vishalv6010@gmail.com?subject=ConQuest%20feedback).

## License

Code is licensed under the MIT License; overview PDFs, lesson content, and visual assets are All Rights Reserved. See [LICENSE](LICENSE).

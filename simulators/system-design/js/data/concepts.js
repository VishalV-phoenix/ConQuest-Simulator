export const concepts = {
  "latency": {
    term: "Latency",
    what: "The time it takes for a single request to travel to the server, be processed, and return a response.",
    why: "Users feel slow responses directly—when latency climbs from tens of milliseconds to seconds, the product feels broken.",
    cost: "Lowering latency often requires caching, extra servers, or placing resources closer to users.",
    interview: "We want low p95/p99 latency, not just a good average, because tail latency hurts real users.",
    related: ["throughput", "scalability"]
  },
  "throughput": {
    term: "Throughput",
    what: "How many requests or operations a system can handle per second (RPS / QPS).",
    why: "Knowing peak throughput tells you when a single machine will run out of CPU, memory, or network capacity.",
    cost: "Increasing throughput without adding capacity increases queueing and drives latency up.",
    interview: "Let's estimate peak QPS first so we know whether one server can handle it or if we need to scale out.",
    related: ["latency", "horizontal-scaling"]
  },
  "scalability": {
    term: "Scalability",
    what: "A system's ability to handle growing traffic or data without degrading performance.",
    why: "Traffic spikes and product growth shouldn't require a full rewrite or cause outages.",
    cost: "Scalable architectures introduce extra moving parts, network hops, and coordination overhead.",
    interview: "We need the system to scale horizontally as traffic grows without turning into a bottleneck.",
    related: ["vertical-scaling", "horizontal-scaling", "throughput"]
  },
  "vertical-scaling": {
    term: "Vertical scaling",
    what: "Upgrading an existing machine with more CPU, RAM, or faster storage (scaling up).",
    why: "It is the simplest way to get more capacity without changing application code.",
    cost: "Hardware hits a hard ceiling, upgrades often require downtime, and one machine is still a single point of failure.",
    interview: "Vertical scaling buys us time early on, but it hits hardware limits and leaves us with a SPOF.",
    related: ["horizontal-scaling", "spof"]
  },
  "horizontal-scaling": {
    term: "Horizontal scaling",
    what: "Adding more machines in parallel and sharing the workload across them (scaling out).",
    why: "Removes the hardware ceiling of one server and lets you add capacity or replace failed machines seamlessly.",
    cost: "Requires a load balancer, stateless servers, and externalized shared state like a separate database.",
    interview: "Instead of buying a bigger box, I'd scale the app tier horizontally behind a load balancer.",
    related: ["vertical-scaling", "load-balancer", "stateless"]
  },
  "availability": {
    term: "Availability",
    what: "The percentage of time a system is operational and able to respond to user requests.",
    why: "If one crash takes down the whole site, availability drops sharply (e.g., 99.9% allows ~8.7 hours of downtime per year).",
    cost: "High availability requires redundant servers, health checks, and removing single points of failure.",
    interview: "Redundant app servers behind a load balancer ensure one machine crashing doesn't cause downtime.",
    related: ["reliability", "spof"]
  },
  "reliability": {
    term: "Reliability",
    what: "The probability that a system performs its intended function accurately without silent errors or data loss over time.",
    why: "A service that stays online but drops writes or returns corrupt data is available yet unreliable.",
    cost: "Improving reliability requires careful state management, durable storage, and failure handling.",
    interview: "Availability means the site responds; reliability means it responds correctly without losing data.",
    related: ["availability", "spof"]
  },
  "spof": {
    term: "Single Point of Failure (SPOF)",
    what: "Any single component whose failure brings down the entire system.",
    why: "Identifying SPOFs reveals where one crash, reboot, or hardware fault causes a total outage.",
    cost: "Eliminating a SPOF means adding redundancy and automatic failover, which adds cost and complexity.",
    interview: "With one server, that machine is a SPOF—adding multiple servers behind a load balancer removes it at the app tier.",
    related: ["availability", "horizontal-scaling", "load-balancer"]
  },
  "stateless": {
    term: "Stateless server",
    what: "An app server that keeps no user session or persistent data in local memory between requests.",
    why: "When servers are stateless, any server can handle any request, making horizontal scaling and replacement trivial.",
    cost: "State must live in a shared external store (like a database or cache), adding a network hop.",
    interview: "I'd keep the app servers stateless and store shared data in the database so any server can serve any user.",
    related: ["horizontal-scaling", "sticky-sessions", "load-balancer"]
  },
  "load-balancer": {
    term: "Load balancer",
    what: "A traffic router that sits in front of multiple servers, distributes requests, and stops sending traffic to unhealthy nodes.",
    why: "Clients hit one stable endpoint while workload is spread evenly across healthy app servers.",
    cost: "Adds a small network hop, and the load balancer itself can become a SPOF unless run in an active-passive or active-active pair.",
    interview: "I'd place a load balancer with active health checks in front of stateless app servers.",
    related: ["horizontal-scaling", "lb-algorithms", "l4-vs-l7", "spof"]
  },
  "lb-algorithms": {
    term: "Load balancing algorithms",
    what: "Rules a load balancer uses to pick which backend server receives the next request (e.g., round-robin, least connections, weighted).",
    why: "Simple round-robin works when requests cost roughly the same; least-connections helps when request durations vary.",
    cost: "More dynamic algorithms require the load balancer to track active connections or server health metrics.",
    interview: "Round-robin is a great default for uniform requests; least-connections is better when request times vary widely.",
    related: ["load-balancer", "sticky-sessions"]
  },
  "sticky-sessions": {
    term: "Sticky sessions",
    what: "Routing all requests from the same user to the same backend server using a cookie or client IP.",
    why: "Useful when legacy apps store session state in local server memory.",
    cost: "Creates uneven load across servers and breaks if that server crashes—stateless design is usually preferred.",
    interview: "We should avoid sticky sessions if possible by keeping servers stateless and storing sessions externally.",
    related: ["stateless", "load-balancer", "lb-algorithms"]
  },
  "l4-vs-l7": {
    term: "L4 vs L7 load balancing",
    what: "Layer 4 routes based on IP and TCP/UDP ports; Layer 7 inspects HTTP headers, URLs, and cookies before routing.",
    why: "L4 is ultra-fast for raw packet forwarding, while L7 enables smart routing (like /api vs /images) and SSL termination.",
    cost: "L7 uses more CPU because it terminates connections and parses HTTP requests.",
    interview: "I'd use an L7 load balancer when we need path-based routing or SSL termination, and L4 for raw TCP throughput.",
    related: ["load-balancer", "lb-algorithms"]
  },
  "read-replica": {
    term: "Read replica",
    what: "A read-only copy of the database that stays synced with the primary and serves SELECT queries.",
    why: "Most apps are read-heavy (~90% reads), so offloading reads keeps the primary fast for writes and adds redundancy.",
    cost: "Async copies can lag slightly behind the primary, meaning a user might briefly read slightly stale data.",
    interview: "Since traffic is read-heavy, I'd add read replicas to scale reads horizontally and keep writes on the primary.",
    related: ["leader-follower", "read-write-ratio", "async-replication"]
  },
  "leader-follower": {
    term: "Leader-follower replication",
    what: "One primary (leader) database handles all writes and streams changes to one or more follower databases that serve reads.",
    why: "Avoids write conflicts by keeping a single source of truth for writes while scaling read capacity.",
    cost: "Write throughput is still limited by the single leader, and failover is needed if the leader crashes.",
    interview: "We'll use a leader-follower setup: all writes go to the primary, and reads fan out across followers.",
    related: ["read-replica", "sync-replication", "async-replication"]
  },
  "sync-replication": {
    term: "Synchronous replication",
    what: "The primary waits until followers confirm they saved a write before acknowledging success to the client.",
    why: "Guarantees zero data loss and strong consistency if the primary fails right after a write.",
    cost: "Every write pays the network latency of the slowest follower, and a down follower can block writes.",
    interview: "Strict synchronous replication gives zero data loss, but hurts write latency and availability.",
    related: ["async-replication", "semi-sync-replication", "leader-follower"]
  },
  "async-replication": {
    term: "Asynchronous replication",
    what: "The primary saves a write, replies to the client immediately, and ships changes to followers in the background.",
    why: "Keeps writes fast and ensures slow or offline replicas never stall the primary.",
    cost: "Followers lag behind slightly (stale reads), and recent writes can be lost if the primary crashes before copying them.",
    interview: "Async replication keeps write latency low, at the cost of slight replication lag on reads.",
    related: ["sync-replication", "semi-sync-replication", "read-replica"]
  },
  "semi-sync-replication": {
    term: "Semi-synchronous replication",
    what: "The primary waits for at least one follower to acknowledge the write, while any extra followers update asynchronously.",
    why: "Balances durability (at least two copies exist) with low write latency.",
    cost: "Still adds one network round-trip per write and slows down if the synchronous replica goes offline.",
    interview: "Semi-sync is a practical middle ground: one replica confirms durability without waiting on every follower.",
    related: ["sync-replication", "async-replication"]
  },
  "read-write-ratio": {
    term: "Read-to-write ratio",
    what: "The proportion of read queries versus write queries hitting your database (often 10:1 or 90% reads).",
    why: "Drives your scaling strategy: read-heavy workloads benefit immediately from read replicas and caching.",
    cost: "Guessing the ratio wrong leads to over-investing in read replicas when writes are the real bottleneck.",
    interview: "Before choosing a database topology, let's check the read-to-write ratio—at 90% reads, replicas help hugely.",
    related: ["read-replica", "leader-follower"]
  },
  "sql-vs-nosql": {
    term: "SQL vs NoSQL",
    what: "Relational (SQL) databases store structured tables with ACID guarantees and joins; NoSQL stores flexible documents, key-values, or wide columns for horizontal scale.",
    why: "SQL excels at structured data, transactions, and complex queries; NoSQL excels at massive write scale or schemaless data.",
    cost: "SQL can be harder to shard across machines; NoSQL often trades away multi-row joins and strict ACID guarantees.",
    interview: "I'd pick SQL by default for relational integrity and ACID transactions, and NoSQL when we need massive write scale or flexible schemas.",
    related: ["leader-follower", "read-replica", "scalability"]
  },
  "replication-lag": {
    term: "Replication lag",
    what: "The short delay between a write completing on the primary database and that change reaching a read replica.",
    why: "With asynchronous replication, network transit and replay time mean followers can momentarily hold older data.",
    cost: "Users who write and immediately read from a replica may think their update vanished.",
    interview: "Async replicas introduce replication lag, so we need strategies like read-your-writes for user-facing updates.",
    related: ["async-replication", "read-your-writes", "read-replica"]
  },
  "read-your-writes": {
    term: "Read-your-writes consistency",
    what: "A guarantee that after a user updates data, their own subsequent reads reflect that change immediately.",
    why: "Prevents the jarring UX bug where a user saves a profile edit, refreshes, and sees the old value.",
    cost: "Routing recent writers straight to the primary sends a bit more read traffic to the leader.",
    interview: "To fix stale profile reads, I'd enforce read-your-writes by routing a user's reads to the primary for a short window after they write.",
    related: ["replication-lag", "leader-follower", "failover"]
  },
  "failover": {
    term: "Failover",
    what: "Automatically detecting that the primary database is down and promoting a healthy read replica to become the new primary.",
    why: "Without failover, a single primary crash stops all writes and breaks the system.",
    cost: "Brief write unavailability during promotion, and async replicas may miss the very last committed writes.",
    interview: "If the primary goes down, automated failover promotes an up-to-date replica so writes can resume quickly.",
    related: ["leader-follower", "availability", "spof"]
  },
  "multi-leader": {
    term: "Multi-leader replication",
    what: "A setup where multiple database nodes accept writes (often across different regions) and sync changes with each other.",
    why: "Lowers write latency for global users and keeps writes working if one data center goes offline.",
    cost: "Two leaders can edit the same row at once, requiring complex write conflict resolution (e.g., last-write-wins).",
    interview: "I'd avoid multi-leader unless we truly need multi-region local writes, because conflict resolution adds real complexity.",
    related: ["leader-follower", "replication-lag", "failover"]
  },
  "cache-hit-miss": {
    term: "Cache hit & cache miss",
    what: "A cache hit means the requested data is already in fast memory; a cache miss means it is absent and must be fetched from the database.",
    why: "Tracking hit ratio (e.g., 80%–95%) shows how much database work your cache is eliminating.",
    cost: "Low hit ratios add extra latency (checking cache first, then querying DB) without saving DB load.",
    interview: "With an 80% cache hit rate on popular reads, we cut database read load by 5x immediately.",
    related: ["cache-aside", "redis-memcached", "latency"]
  },
  "cache-aside": {
    term: "Cache-aside (lazy loading)",
    what: "The app checks the cache first; on a miss, it queries the DB, stores the result in the cache, and returns it.",
    why: "Only actually requested data enters the cache, and if the cache goes down, traffic still falls back to the DB.",
    cost: "The first request for a key pays a cache miss penalty, and cached data can go stale until its TTL expires or it is invalidated.",
    interview: "Cache-aside is my default pattern: check Redis first, fall back to the DB on a miss, and populate the cache.",
    related: ["cache-hit-miss", "read-through", "write-through", "ttl"]
  },
  "read-through": {
    term: "Read-through cache",
    what: "The app talks only to the cache, and the cache itself fetches missing data from the database on a miss.",
    why: "Simplifies application code because cache loading logic lives in one place.",
    cost: "Requires a cache provider or wrapper that understands your database schema and queries.",
    interview: "Unlike cache-aside where the app loads on a miss, read-through lets the cache layer fetch from the DB itself.",
    related: ["cache-aside", "write-through"]
  },
  "write-through": {
    term: "Write-through cache",
    what: "Every write goes synchronously to the cache and the database together before returning success.",
    why: "Keeps the cache always fresh with the database, avoiding stale reads after writes.",
    cost: "Adds write latency (two writes per update) and fills the cache with data that may never be read.",
    interview: "Write-through keeps the cache consistent on every write, at the cost of slightly higher write latency.",
    related: ["write-back", "write-around", "cache-aside"]
  },
  "write-back": {
    term: "Write-back (write-behind) cache",
    what: "Writes update the cache immediately and return fast, while flushing changes to the database asynchronously in batches.",
    why: "Delivers ultra-fast write throughput and coalesces frequent updates to the same key.",
    cost: "Risk of data loss if the cache crashes before flushing dirty entries to the database.",
    interview: "Write-back gives amazing write speed for counters or analytics, but risks losing un-flushed writes on a crash.",
    related: ["write-through", "write-around"]
  },
  "write-around": {
    term: "Write-around cache",
    what: "Writes go straight to the database, skipping the cache; only data that is later read gets loaded into the cache.",
    why: "Prevents rarely read writes (like logs or cold uploads) from flooding and evicting hot cache entries.",
    cost: "A write followed immediately by a read causes a cache miss, and updating an existing key leaves stale cache unless invalidated.",
    interview: "Write-around keeps write-once data from polluting the cache, pairing nicely with cache-aside.",
    related: ["cache-aside", "write-through", "stale-data"]
  },
  "ttl": {
    term: "TTL (Time-To-Live)",
    what: "An expiration timer attached to each cached entry after which it is automatically removed or treated as stale.",
    why: "Bounds how long stale data can live and prevents unbounded memory growth.",
    cost: "Too short a TTL lowers cache hit rate; too long serves outdated values after updates.",
    interview: "Every cached key should have a sensible TTL so stale entries eventually expire even if invalidation fails.",
    related: ["stale-data", "cache-aside", "lru"]
  },
  "lru": {
    term: "LRU (Least Recently Used)",
    what: "An eviction policy that discards the cache item that hasn't been accessed for the longest time when memory is full.",
    why: "Simple and effective when recently accessed items are likely to be requested again soon.",
    cost: "A large one-time scan can push hot items out unless paired with smarter admission or LFU.",
    interview: "LRU is a great general-purpose eviction policy when cache memory fills up.",
    related: ["lfu", "fifo", "ttl"]
  },
  "lfu": {
    term: "LFU (Least Frequently Used)",
    what: "An eviction policy that discards the cache item with the fewest total accesses when memory is full.",
    why: "Protects consistently popular hot keys from being evicted by one-off traffic bursts.",
    cost: "Needs frequency tracking and decay over time so old popular items don't stay stuck forever.",
    interview: "If a workload has strong long-term hot keys, LFU protects them better than LRU.",
    related: ["lru", "fifo"]
  },
  "fifo": {
    term: "FIFO (First-In, First-Out)",
    what: "An eviction policy that evicts the oldest inserted cache item regardless of how often or recently it was read.",
    why: "Very cheap to implement with a simple queue.",
    cost: "Often evicts hot items just because they were cached earlier, giving a lower hit rate than LRU or LFU.",
    interview: "FIFO is easy to implement, though LRU or LFU usually yields a higher cache hit rate.",
    related: ["lru", "lfu"]
  },
  "redis-memcached": {
    term: "Redis vs Memcached",
    what: "Two popular distributed in-memory caches: Memcached is simple multi-threaded key-value RAM; Redis adds rich data structures, persistence, and clustering.",
    why: "In-memory lookups take sub-millisecond time compared to disk-backed database queries.",
    cost: "Memory is far more expensive per GB than disk, and a shared cache cluster needs monitoring and failover.",
    interview: "I'd pick Redis when we need data structures (sorted sets, hashes) or replication, and Memcached for pure simple string caching.",
    related: ["cache-aside", "cache-hit-miss"]
  },
  "stale-data": {
    term: "Stale cache data",
    what: "Cached values that no longer match the latest update saved in the database.",
    why: "Happens whenever the database updates without invalidating or updating the corresponding cache key.",
    cost: "Users see outdated prices, profiles, or counts until invalidation or TTL expiry.",
    interview: "We limit stale data by deleting/updating the cache key on writes and always setting a fallback TTL.",
    related: ["ttl", "cache-aside", "write-through"]
  },
  "cache-stampede": {
    term: "Cache stampede (thundering herd)",
    what: "When a popular cached key expires and hundreds of concurrent requests miss at once and all hammer the database together.",
    why: "Without coordination, every cache miss independently queries the DB for the exact same key at the exact same moment.",
    cost: "Can overwhelm and crash the database right when traffic is highest.",
    interview: "To prevent a cache stampede, I'd coalesce concurrent misses with a per-key lock so only one request queries the DB, and add TTL jitter.",
    related: ["jitter", "ttl", "cache-penetration", "cache-aside"]
  },
  "cache-penetration": {
    term: "Cache penetration",
    what: "Repeated requests for keys that do not exist in either the cache or the database, causing every lookup to hit the DB.",
    why: "Normal cache-aside only caches found rows, so nonexistent IDs (e.g., invalid user lookups or bots) bypass the cache every time.",
    cost: "Attackers or bugs requesting missing IDs can overload the database directly.",
    interview: "We can stop cache penetration by caching short-TTL empty markers or putting a Bloom filter in front of the cache.",
    related: ["bloom-filter", "cache-stampede", "cache-aside"]
  },
  "bloom-filter": {
    term: "Bloom filter",
    what: "A compact probabilistic set that quickly answers either 'definitely not in the set' or 'might be in the set'.",
    why: "Lets you reject queries for nonexistent keys in memory before ever hitting the cache or database.",
    cost: "Small false-positive rate (a few missing keys still check the DB), and standard Bloom filters don't support easy deletes.",
    interview: "A Bloom filter in front of the cache blocks requests for nonexistent keys so they never reach the database.",
    related: ["cache-penetration", "cache-stampede"]
  },
  "jitter": {
    term: "Jitter",
    what: "Adding a small random offset to timers such as cache TTLs or retry backoff delays.",
    why: "Prevents thousands of keys or clients from expiring or retrying in synchronized waves.",
    cost: "Expiration times vary slightly (e.g., 55–65 seconds instead of exactly 60 seconds).",
    interview: "Adding ±10% random jitter to TTLs ensures cached keys don't all expire at the exact same second.",
    related: ["cache-stampede", "ttl"]
  },
  "sharding": {
    term: "Sharding (horizontal partitioning)",
    what: "Splitting one large dataset into smaller independent databases (shards), each holding a subset of rows and handling its own writes.",
    why: "A single primary DB eventually hits disk, memory, or write-throughput limits—read replicas can't scale writes.",
    cost: "Makes cross-shard joins, global transactions, and resharding much harder.",
    interview: "Once writes outgrow one primary, I'd shard horizontally across multiple DB nodes using a well-chosen shard key.",
    related: ["shard-key", "hash-sharding", "range-sharding", "hot-shard"]
  },
  "shard-key": {
    term: "Shard key",
    what: "The column or attribute (such as user_id or tenant_id) used to decide which shard stores a given record.",
    why: "A good shard key spreads writes and storage evenly and keeps a single user's queries on one shard.",
    cost: "Choosing a bad shard key creates hot shards or forces slow scatter-gather queries across all shards.",
    interview: "Picking a high-cardinality shard key like user_id keeps most queries single-shard and avoids hotspots.",
    related: ["sharding", "hot-shard", "hash-sharding"]
  },
  "range-sharding": {
    term: "Range-based sharding",
    what: "Assigning contiguous ranges of keys to shards (e.g., A–M on Shard A, N–Z on Shard B, or by date).",
    why: "Makes range queries (such as 'orders between Jan 1 and Jan 7') very fast on a single shard.",
    cost: "Prone to hot shards when new writes cluster in the latest range (like today's timestamp).",
    interview: "Range sharding speeds up range scans, though timestamp ranges can create a write hotspot on the newest shard.",
    related: ["hash-sharding", "directory-sharding", "hot-shard"]
  },
  "hash-sharding": {
    term: "Hash-based sharding",
    what: "Applying a hash function to the shard key (e.g., hash(key) mod N) to distribute records evenly across N shards.",
    why: "Breaks up sequential patterns so writes and data spread uniformly across all shards.",
    cost: "Range queries have to hit every shard, and changing N with simple mod N remaps almost every key.",
    interview: "Hash sharding gives even write distribution, though adding shards later calls for consistent hashing.",
    related: ["range-sharding", "sharding", "shard-key"]
  },
  "directory-sharding": {
    term: "Directory-based sharding",
    what: "Using a separate lookup service/table that maps each key or tenant directly to its shard location.",
    why: "Lets you move individual tenants or keys between shards flexibly without changing a hash formula.",
    cost: "Every query pays an extra lookup hop, and the lookup directory itself must stay highly available and fast.",
    interview: "Directory sharding gives maximum flexibility for rebalancing large tenants, at the cost of a lookup service.",
    related: ["hash-sharding", "range-sharding", "sharding"]
  },
  "hot-shard": {
    term: "Hot shard (celebrity problem)",
    what: "An uneven workload where one shard receives far more traffic than the others because one shard key is hugely popular.",
    why: "Even with hash sharding, all requests for a viral user or mega-tenant land on the same shard.",
    cost: "One overloaded shard degrades even while other shards sit mostly idle.",
    interview: "We can mitigate hot shards by caching hot keys in Redis or adding a random suffix to split extreme celebrity keys.",
    related: ["shard-key", "sharding", "cache-aside"]
  },
  "cross-shard-joins": {
    term: "Cross-shard joins",
    what: "Queries that need to combine or join rows living on two or more different database shards.",
    why: "Once tables are split across separate machines, the database can no longer perform fast local joins.",
    cost: "Requires scatter-gather queries in app code, high latency, and complex distributed transactions.",
    interview: "To avoid expensive cross-shard joins, we choose a shard key that co-locates related data or denormalize.",
    related: ["sharding", "shard-key"]
  },
  "consistent-hashing": {
    term: "Consistent hashing",
    what: "A hashing scheme that maps both servers and keys onto a circular ring so adding or removing a server only moves about K/N keys.",
    why: "With simple hash(key) mod N, adding one shard changes N and remaps almost every key, triggering massive cache misses and data migration.",
    cost: "Slightly more complex routing metadata than modulo hashing, and requires virtual nodes for balanced distribution.",
    interview: "I'd use consistent hashing instead of mod-N so scaling from N to N+1 shards only moves ~1/(N+1) of the keys.",
    related: ["hash-ring", "virtual-nodes", "hash-sharding"]
  },
  "hash-ring": {
    term: "Hash ring",
    what: "A conceptual 0°–360° circle of hash values where each key walks clockwise to land on the first server it meets.",
    why: "Gives a clear, deterministic way to place shards and keys without depending on the total server count N.",
    cost: "With only a few physical servers placed directly on the ring, gaps between servers can be uneven.",
    interview: "On a hash ring, each key maps to the nearest server clockwise, keeping key movement strictly local when a node joins or leaves.",
    related: ["consistent-hashing", "virtual-nodes"]
  },
  "virtual-nodes": {
    term: "Virtual nodes (vnodes)",
    what: "Placing multiple hash points per physical server around the hash ring instead of just one point per machine.",
    why: "Evens out key distribution across servers and prevents one server from inheriting a huge slice when another node fails.",
    cost: "Slightly larger routing table in memory (e.g., 100–200 vnodes per shard).",
    interview: "Using virtual nodes on the hash ring ensures uniform load balance even with only a handful of shards.",
    related: ["hash-ring", "consistent-hashing"]
  },
  "message-queue": {
    term: "Message queue",
    what: "A durable buffer between services that stores tasks/events so producers can reply fast while background workers process them asynchronously.",
    why: "Removes slow tasks (emails, image resizing, webhooks) from the user's request path and absorbs traffic spikes.",
    cost: "Adds eventual consistency (work finishes moments later) and another distributed component to monitor.",
    interview: "I'd decouple slow signup side-effects like emails and image resizing onto a message queue so the API stays fast under spikes.",
    related: ["producer-consumer", "backpressure", "dead-letter-queue"]
  },
  "producer-consumer": {
    term: "Producer-consumer pattern",
    what: "An architecture where producers push jobs into a queue and independent consumers (workers) pull and execute them at their own pace.",
    why: "Decouples traffic arrival speed from processing speed so you can scale app servers and workers separately.",
    cost: "Requires tracking job status, retries, and failures asynchronously instead of returning one immediate result.",
    interview: "Producers enqueue jobs and return 202 Accepted fast, while consumers scale independently to drain the backlog.",
    related: ["message-queue", "backpressure", "kafka-rabbitmq-sqs"]
  },
  "queue-vs-pubsub": {
    term: "Queue vs Pub/Sub",
    what: "A point-to-point queue delivers each message to one worker; pub/sub broadcasts each event to all subscribed services.",
    why: "Use a queue to share a work backlog across workers, and pub/sub when multiple teams/services need to react to the same event.",
    cost: "Pub/sub fans out messages to many consumers, requiring each subscriber to manage its own retries and offsets.",
    interview: "I'd use a work queue for background jobs like resizing images, and pub/sub when billing, analytics, and email all subscribe to OrderCreated.",
    related: ["message-queue", "kafka-rabbitmq-sqs", "ordering"]
  },
  "ordering": {
    term: "Message ordering",
    what: "Guaranteeing messages are processed in the exact order they were produced—usually per key/partition rather than globally.",
    why: "Matters when state transitions depend on sequence (e.g., 'created' must happen before 'cancelled').",
    cost: "Strict ordering limits parallelism per partition/key, because only one consumer can process a partition sequentially.",
    interview: "Instead of global FIFO which bottlenecks throughput, I'd partition by entity ID (like user_id) to preserve per-user ordering.",
    related: ["message-queue", "kafka-rabbitmq-sqs", "producer-consumer"]
  },
  "dead-letter-queue": {
    term: "Dead-letter queue (DLQ)",
    what: "A separate holding queue where messages go after failing processing repeatedly past a retry limit.",
    why: "Prevents one corrupt or buggy ('poison pill') message from blocking healthy messages behind it forever.",
    cost: "Needs alerting and tooling so engineers inspect and replay DLQ messages later.",
    interview: "After N failed retries, we route poison messages to a dead-letter queue so they don't stall the main workers.",
    related: ["message-queue", "backpressure"]
  },
  "backpressure": {
    term: "Backpressure",
    what: "A flow-control signal where overloaded consumers or full queues slow down or reject incoming work from upstream producers.",
    why: "Stops sustained traffic spikes from exhausting queue/worker memory or crashing downstream databases once buffering fills up.",
    cost: "When limits are reached, upstream callers must wait, slow down, or receive a 429/503 error.",
    interview: "A queue buffers short bursts for load leveling, and when queue depth keeps climbing we apply backpressure—slowing producers, autoscaling workers, or shedding load.",
    related: ["message-queue", "producer-consumer"]
  },
  "kafka-rabbitmq-sqs": {
    term: "Kafka vs RabbitMQ vs SQS",
    what: "Three popular messaging systems: Kafka is a high-throughput distributed event log; RabbitMQ is a flexible smart broker; SQS is a managed AWS queue.",
    why: "Choose Kafka for high-volume event streams and replay, RabbitMQ for complex routing, and SQS for zero-ops simple work queues.",
    cost: "Kafka and RabbitMQ require cluster sizing and ops (unless managed), while SQS lacks Kafka-style long-term log replay.",
    interview: "For simple async background jobs I'd pick SQS or RabbitMQ; for high-throughput replayable event streams I'd pick Kafka.",
    related: ["message-queue", "queue-vs-pubsub", "ordering"]
  },
  "at-most-once": {
    term: "At-most-once delivery",
    what: "Messages are sent once without retries—if a network drop or worker crash happens, the message is lost rather than duplicated.",
    why: "Fast and simple for non-critical telemetry like metrics or clickstream logs where occasional drops are fine.",
    cost: "Real user actions, orders, or payments can disappear silently.",
    interview: "At-most-once is fine for best-effort metrics, never for payments or orders.",
    related: ["at-least-once", "exactly-once", "idempotent"]
  },
  "at-least-once": {
    term: "At-least-once delivery",
    what: "The queue keeps redelivering a message until the consumer acknowledges (acks) completion.",
    why: "Guarantees no message is lost even when workers crash or network acks drop.",
    cost: "If an ack is lost after work completes, the consumer receives the same message again.",
    interview: "Most queues provide at-least-once delivery by default, so we pair it with idempotent consumers.",
    related: ["at-most-once", "exactly-once", "idempotent", "idempotency-key"]
  },
  "exactly-once": {
    term: "Exactly-once processing",
    what: "The effect of each message happens once—achieved in practice by combining at-least-once delivery with idempotent consumers.",
    why: "Users should never be charged twice or lose an order even when retries happen.",
    cost: "Requires deduplication state (like processed IDs) or transactional coordination.",
    interview: "True network-level exactly-once is impossible across distributed systems, so we achieve effectively-once via at-least-once plus idempotency.",
    related: ["at-least-once", "idempotent", "idempotency-key"]
  },
  "idempotent": {
    term: "Idempotency",
    what: "An operation that produces the same result whether it runs once or multiple times with the same inputs.",
    why: "Makes retries and queue redeliveries completely safe for payments, webhooks, and API writes.",
    cost: "Requires tracking unique request/message keys or structuring writes to be repeatable.",
    interview: "Making our payment worker idempotent means a lost ack and redelivery will never double-charge the customer.",
    related: ["idempotency-key", "at-least-once", "upsert"]
  },
  "idempotency-key": {
    term: "Idempotency key",
    what: "A unique client- or producer-generated ID (such as a UUID) attached to a request or message so the receiver can detect repeats.",
    why: "Lets the worker look up whether an ID was already processed and safely skip duplicates.",
    cost: "Requires storing processed keys in a fast DB/cache table with a retention TTL.",
    interview: "We attach a unique idempotency key to each payment job and check our processed-IDs store inside a transaction before charging.",
    related: ["idempotent", "upsert", "exactly-once"]
  },
  "upsert": {
    term: "Upsert",
    what: "An atomic 'insert if not exists, otherwise update (or ignore)' database operation.",
    why: "Turns duplicate writes into a single safe operation without race conditions between separate SELECT and INSERT queries.",
    cost: "Relies on a unique index or primary key constraint in the database.",
    interview: "Using a unique constraint on message_id with an upsert makes deduplication atomic.",
    related: ["idempotent", "idempotency-key"]
  },
  "cap-theorem": {
    term: "CAP theorem",
    what: "In a distributed data store during a network partition (P), you must choose between Consistency (C: every read sees the latest write) and Availability (A: every request gets a non-error response).",
    why: "Explains the fundamental trade-off when data centers lose connectivity to each other.",
    cost: "You cannot guarantee both strong consistency and 100% availability while a partition is active.",
    interview: "Since network partitions are inevitable, CAP is really a choice between CP and AP during a split.",
    related: ["partition", "cp-vs-ap", "pacelc"]
  },
  "partition": {
    term: "Network partition",
    what: "A network failure that splits nodes or data centers so they cannot communicate with each other even though each side is still running.",
    why: "Real networks drop packets, cut fiber, or experience switch failures—partitions always happen eventually.",
    cost: "Forces systems to choose between rejecting writes/reads (CP) or risking diverging state (AP).",
    interview: "When a partition separates two regions, replicas can't sync, forcing our CP vs AP decision.",
    related: ["cap-theorem", "cp-vs-ap"]
  },
  "cp-vs-ap": {
    term: "CP vs AP",
    what: "CP systems refuse requests on the partitioned side to preserve correctness; AP systems keep answering with potentially stale data.",
    why: "Different features have different tolerances: money transfers need CP, while likes/feeds prefer AP.",
    cost: "CP sacrifices availability during splits; AP requires conflict resolution or tolerating stale reads.",
    interview: "I'd choose CP for payments and inventory, and AP for social feeds, view counts, and likes.",
    related: ["cap-theorem", "strong-consistency", "eventual-consistency"]
  },
  "pacelc": {
    term: "PACELC theorem",
    what: "Extends CAP: if there is a Partition (P), trade off Availability (A) vs Consistency (C); Else (E) when healthy, trade off Latency (L) vs Consistency (C).",
    why: "Even when the network is healthy, synchronous replication for strong consistency adds latency.",
    cost: "Reminds you that consistency has a latency cost in normal operation, not only during outages.",
    interview: "PACELC captures the everyday trade-off too: even without a partition, strong consistency costs extra latency.",
    related: ["cap-theorem", "cp-vs-ap", "sync-replication"]
  },
  "strong-consistency": {
    term: "Strong consistency",
    what: "Every read is guaranteed to return the most recent completed write (linearizability).",
    why: "Essential when stale reads cause wrong decisions, like bank balances or seat reservations.",
    cost: "Higher write latency and lower availability during network partitions.",
    interview: "Financial ledgers need strong consistency even if it adds coordination latency.",
    related: ["eventual-consistency", "cp-vs-ap", "sync-replication"]
  },
  "eventual-consistency": {
    term: "Eventual consistency",
    what: "Reads may briefly return stale data right after a write, but all replicas converge to the same value once updates finish propagating.",
    why: "Keeps reads and writes ultra-fast and highly available across regions.",
    cost: "Application and UI must tolerate temporary staleness or out-of-order updates.",
    interview: "For feeds and counters, eventual consistency keeps latency tiny and availability high.",
    related: ["strong-consistency", "replication-lag", "cp-vs-ap"]
  },
  "acid-c-vs-cap-c": {
    term: "ACID C vs CAP C",
    what: "ACID Consistency means database invariants/constraints (like foreign keys and non-negative balances) stay valid; CAP Consistency means all replicas show the same latest value.",
    why: "Interviewers often test that you don't confuse single-DB transaction invariants with distributed linearizability.",
    cost: "Mixing up the two leads to muddled trade-off explanations.",
    interview: "ACID's C is about data invariants; CAP's C is about all nodes agreeing on the latest write.",
    related: ["cap-theorem", "strong-consistency"]
  },
  "rate-limiting": {
    term: "Rate limiting",
    what: "Capping how many requests a user, API key, or IP address can send within a time window.",
    why: "Stops bots, scrapers, and accidental retry loops from starving real users and driving up cloud bills.",
    cost: "Requires fast shared counters (often Redis) and careful thresholds so legitimate spikes aren't blocked.",
    interview: "I'd place rate limiting at the API gateway using token bucket or sliding window per user/IP, returning HTTP 429.",
    related: ["api-gateway", "token-bucket", "http-429"]
  },
  "api-gateway": {
    term: "API gateway",
    what: "A single front-door proxy that handles routing, authentication, SSL termination, and rate limiting before requests reach backend servers.",
    why: "Centralizes cross-cutting concerns so every microservice doesn't re-implement auth and rate limits.",
    cost: "Becomes a critical hop on every request—must run redundantly and stay super fast.",
    interview: "An API gateway in front of our load balancer rejects abusive bursts with 429 before they touch app servers.",
    related: ["rate-limiting", "reverse-proxy", "load-balancer"]
  },
  "reverse-proxy": {
    term: "Reverse proxy",
    what: "A server sitting in front of backend servers that receives client requests, forwards them, and returns responses (e.g., Nginx, Envoy).",
    why: "Provides SSL termination, caching, compression, security filtering, and load balancing.",
    cost: "Adds one network hop and config complexity.",
    interview: "Both our API gateway and load balancer act as reverse proxies protecting our internal app tier.",
    related: ["api-gateway", "load-balancer"]
  },
  "token-bucket": {
    term: "Token bucket",
    what: "A rate-limiting algorithm where a bucket refills at a steady rate up to a max capacity; each request spends 1 token, and an empty bucket rejects requests.",
    why: "Allows brief legitimate bursts (up to bucket capacity) while enforcing a steady average rate.",
    cost: "Needs atomic read-update of tokens and timestamp per user/IP.",
    interview: "Token bucket is my go-to rate limiter because it allows natural short bursts while blocking sustained abuse.",
    related: ["leaky-bucket", "fixed-window", "sliding-window", "rate-limiting"]
  },
  "leaky-bucket": {
    term: "Leaky bucket",
    what: "Requests enter a fixed-size queue (bucket) and drain out at a constant rate; excess arrivals overflow and are dropped.",
    why: "Smooths bursty traffic into a completely steady output rate for fragile backends.",
    cost: "Does not allow fast bursts—queued requests wait for the fixed drain tick.",
    interview: "Leaky bucket smooths output to a strict constant rate, whereas token bucket permits controlled bursts.",
    related: ["token-bucket", "rate-limiting"]
  },
  "fixed-window": {
    term: "Fixed window counter",
    what: "Counts requests per discrete time bucket (e.g., 100 req per minute) and resets at the minute boundary.",
    why: "Extremely simple and cheap—just one counter per key per window.",
    cost: "Boundary burst bug: 100 requests at 12:00:59 and 100 at 12:01:01 sends 200 requests in 2 seconds.",
    interview: "Fixed window is easy, though a burst straddling the window edge can double the allowed rate.",
    related: ["sliding-window", "token-bucket"]
  },
  "sliding-window": {
    term: "Sliding window",
    what: "Tracks request counts smoothly over a rolling time window (using logs or weighted previous/current counters) to prevent boundary spikes.",
    why: "Eliminates the edge-of-minute burst loophole of fixed windows.",
    cost: "Sliding log stores timestamps per request (more memory); sliding counter approximates with tiny extra math.",
    interview: "Sliding window counter gives smooth accuracy without storing every request timestamp.",
    related: ["fixed-window", "token-bucket"]
  },
  "http-429": {
    term: "HTTP 429 Too Many Requests",
    what: "The standard HTTP status code telling a client it exceeded its rate limit (often paired with a Retry-After header).",
    why: "Signals well-behaved clients to back off cleanly instead of hammering retries.",
    cost: "Clients must handle 429 gracefully with backoff.",
    interview: "When the gateway's rate limit trips, we fail fast with HTTP 429 and a Retry-After header.",
    related: ["rate-limiting", "retries-backoff"]
  },
  "timeouts": {
    term: "Timeouts",
    what: "A maximum time limit for waiting on a network call or dependency before aborting the request.",
    why: "Stops a slow third-party API from tying up all app server threads until the entire site freezes.",
    cost: "Too short a timeout fails valid slow calls; too long lets threads pile up.",
    interview: "Every outbound dependency call must have an explicit connect and read timeout—never wait forever.",
    related: ["retries-backoff", "circuit-breaker"]
  },
  "retries-backoff": {
    term: "Retries with exponential backoff + jitter",
    what: "Retrying failed idempotent calls with doubling wait times (100ms, 200ms, 400ms...) plus random jitter.",
    why: "Recovers from brief blips without creating a synchronized retry storm that crushes a recovering dependency.",
    cost: "Only safe for idempotent calls—retrying non-idempotent writes can cause duplicate charges.",
    interview: "I'd retry only idempotent calls with capped exponential backoff and jitter so we don't DDoS our own dependency.",
    related: ["timeouts", "circuit-breaker", "idempotent", "jitter"]
  },
  "circuit-breaker": {
    term: "Circuit breaker",
    what: "A safety switch that trips Open when a dependency fails repeatedly, immediately returning a fallback without calling the failing service until a cooldown allows a Half-Open probe.",
    why: "Protects your app servers from wasting threads on a known-broken dependency and gives the dependency breathing room to recover.",
    cost: "Users get degraded fallback behavior while Open, and thresholds need careful tuning.",
    interview: "A circuit breaker cycles Closed → Open → Half-Open so a failing Payment API triggers fast fallbacks instead of cascading outages.",
    related: ["timeouts", "retries-backoff", "redundancy-failover"]
  },
  "redundancy-failover": {
    term: "Redundancy & fallback",
    what: "Having backup providers, standby nodes, or graceful degraded responses when a primary dependency fails.",
    why: "Keeps core user journeys alive even when an external vendor goes down.",
    cost: "Multi-provider integration or warm standbys add engineering and vendor cost.",
    interview: "Alongside a circuit breaker, we can return a graceful 'queued for payment' fallback or route to a secondary payment provider.",
    related: ["circuit-breaker", "failover", "spof"]
  },
  "cdn": {
    term: "CDN (Content Delivery Network)",
    what: "A globally distributed network of edge servers (PoPs) that cache and serve static files close to end users.",
    why: "Cross-continent round trips take ~150+ ms due to the speed of light—a nearby edge cuts static asset latency to ~10–20 ms and offloads origin bandwidth.",
    cost: "CDN bandwidth costs money, and updating cached assets requires cache-busting filenames (like app.v2.js) or purge/TTL invalidation.",
    interview: "I'd serve static assets like images, JS, and CSS from a CDN edge near global users while routing dynamic API calls to the origin.",
    related: ["edge-caching", "pull-vs-push-cdn", "latency-numbers"]
  },
  "edge-caching": {
    term: "Edge caching",
    what: "Storing copies of static assets, media, or public API responses at regional edge nodes located near users.",
    why: "Eliminates long-haul ocean fiber round trips for repeated static downloads and shields the origin from spikes.",
    cost: "Not suitable for personalized or private real-time data unless carefully keyed and invalidated.",
    interview: "Edge caching handles 100% of our static assets near users without touching our origin servers.",
    related: ["cdn", "pull-vs-push-cdn", "ttl"]
  },
  "pull-vs-push-cdn": {
    term: "Pull vs Push CDN",
    what: "A Pull CDN fetches missing files from your origin on the first user request and caches them; a Push CDN receives files uploaded directly by your deploy pipeline.",
    why: "Pull CDNs are zero-maintenance for most web apps; Push CDNs shine for large, rarely changing media libraries.",
    cost: "Pull CDNs pay one origin miss on the first request per region; Push CDNs require managing uploads and deletions yourself.",
    interview: "I'd default to a Pull CDN with versioned asset URLs and long TTLs, and use a Push CDN for massive pre-uploaded video/media.",
    related: ["cdn", "edge-caching", "cache-aside"]
  },
  "latency-numbers": {
    term: "Latency numbers to know",
    what: "Order-of-magnitude timing rules of thumb: RAM ~0.1 µs, SSD ~0.1 ms, intra-DC network ~0.5 ms, disk seek/DB ~5–10 ms, cross-continent round trip ~150 ms.",
    why: "Explains why a single cross-continent hop dwarfs CPU or RAM optimizations and why caching and CDNs matter so much.",
    cost: "Ignoring physical distance leads to optimizing microsecond code while users still wait hundreds of milliseconds on network round trips.",
    interview: "Since a cross-continent round trip is ~150 ms, moving static files to a CDN edge saves far more time than micro-optimizing app code.",
    related: ["latency", "cdn", "edge-caching"]
  }
};

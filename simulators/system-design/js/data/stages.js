export const stages = [
  {
    id: 1,
    implemented: true,
    title: "One server",
    focus: ["clients", "server"],
    intro: "Everything runs on a single machine: the application code and its database live together.",
    initialTopology: {
      nodes: ["clients", "server"],
      edges: [["clients", "server"]]
    },
    fix: {
      addNodes: ["lb", "app1", "app2", "app3", "db"],
      removeNodes: ["server"],
      addEdges: [
        ["clients", "lb"],
        ["lb", "app1"],
        ["lb", "app2"],
        ["lb", "app3"],
        ["app1", "db"],
        ["app2", "db"],
        ["app3", "db"]
      ],
      removeEdges: [["clients", "server"]]
    },
    fixSummary:
      "Traffic now passes through a {{load-balancer}} to 3 {{stateless|stateless}} app servers sharing one database. Data moved out of the app servers so every server handles any request.",
    traffic: {
      baseRate: 3,
      incidentRate: 15
    },
    incident: {
      title: "The server is overloaded",
      text: "Traffic jumped 5x. CPU hit 100%, {{latency}} climbed from 40 ms to over 3 seconds, and the single machine crashed—taking the entire product down.",
      effect: "serverOverload"
    },
    question: {
      prompt: "How do we handle more {{throughput}} and avoid one machine taking the whole site down?",
      options: [
        {
          text: "Buy a much bigger server ({{vertical-scaling}})",
          correct: false,
          explanation:
            "Helps briefly, but hits a hardware limit, often needs downtime to upgrade, and remains a {{spof|SPOF}}."
        },
        {
          text: "Run several app servers behind a {{load-balancer}}",
          correct: true,
          explanation:
            "Adds capacity via {{horizontal-scaling}} and removes the {{spof|SPOF}} at the app tier by spreading traffic across {{stateless|stateless}} servers.",
          tradeoff:
            "Adds a network hop and requires moving shared data into an external database. The load balancer and single DB also need redundancy later."
        },
        {
          text: "Ask users to retry later when traffic spikes",
          correct: false,
          explanation:
            "Does not add capacity or improve {{availability}}—users still get errors, and retries can make overload worse."
        }
      ]
    },
    learnConcepts: [
      "latency",
      "throughput",
      "scalability",
      "vertical-scaling",
      "horizontal-scaling",
      "availability",
      "reliability",
      "spof",
      "stateless",
      "load-balancer",
      "lb-algorithms",
      "sticky-sessions",
      "l4-vs-l7"
    ]
  },
  {
    id: 2,
    implemented: true,
    title: "Database bottleneck",
    focus: ["lb", "app1", "app2", "app3", "db"],
    intro:
      "The load balancer and 3 stateless app servers handle requests smoothly, but all queries still hit one shared database.",
    fix: {
      addNodes: ["db-primary", "replica1", "replica2"],
      removeNodes: ["db"],
      addEdges: [
        ["app1", "db-primary"],
        ["app2", "db-primary"],
        ["app3", "db-primary"],
        ["app1", "replica1"],
        ["app2", "replica1"],
        ["app3", "replica1"],
        ["app1", "replica2"],
        ["app2", "replica2"],
        ["app3", "replica2"],
        ["db-primary", "replica1"],
        ["db-primary", "replica2"]
      ],
      removeEdges: [
        ["app1", "db"],
        ["app2", "db"],
        ["app3", "db"]
      ]
    },
    fixSummary:
      "Writes go to DB Primary and replicate to 2 Read Replicas. Roughly 90% of traffic (reads) now spreads across the replicas, keeping the database healthy.",
    traffic: {
      baseRate: 5,
      incidentRate: 16,
      readRatio: 0.9
    },
    incident: {
      title: "The database is overloaded",
      text: "The app tier is fine, but ~90% of traffic is read queries hitting the single DB. Reads queue up, {{latency}} spikes, and if this single DB dies, all data is unavailable.",
      effect: "dbOverload"
    },
    question: {
      prompt: "Reads make up ~90% of traffic and are overloading the single database. What should we do?",
      options: [
        {
          text: "Add more app servers ({{horizontal-scaling}})",
          correct: false,
          explanation:
            "The bottleneck is the database, not the app tier. More app servers would still send all queries to the same overloaded DB."
        },
        {
          text: "Upgrade the {{load-balancer}} to make it faster",
          correct: false,
          explanation:
            "Unrelated to the bottleneck—the load balancer has plenty of capacity while queries are queuing inside the database."
        },
        {
          text: "Add {{read-replica|read replicas}} ({{leader-follower}})",
          correct: true,
          explanation:
            "With a 90:10 {{read-write-ratio|read-write ratio}}, offloading reads to replicas drops load on the primary dramatically and adds read redundancy.",
          tradeoff:
            "{{async-replication|Asynchronous replication}} means replicas can lag slightly behind the primary, and the primary is still a single write bottleneck."
        }
      ]
    },
    learnConcepts: [
      "read-replica",
      "leader-follower",
      "sync-replication",
      "async-replication",
      "semi-sync-replication",
      "read-write-ratio",
      "sql-vs-nosql"
    ]
  },
  {
    id: 3,
    implemented: true,
    title: "Stale reads",
    focus: ["app2", "db-primary", "replica1", "replica2"],
    intro:
      "Reads scale across 2 read replicas while writes go to DB Primary and copy over asynchronously.",
    fix: {
      highlightEdges: [["app2", "db-primary"]],
      edgeLabel: "Recent writes → Primary"
    },
    fixEffect: "failoverDemo",
    fixDurationMs: 3600,
    fixSummary:
      "Recent writers route straight to DB Primary for a short window ({{read-your-writes|read-your-writes}}). Automated {{failover}} also promotes a replica if DB Primary ever goes down.",
    traffic: {
      baseRate: 6,
      incidentRate: 7,
      readRatio: 0.85,
      readYourWrites: false
    },
    postFixTraffic: {
      readYourWrites: true
    },
    incident: {
      title: "Stale read after profile update",
      text: "A user updated their profile name on DB Primary, refreshed, and saw their old name. {{replication-lag|Replication lag}} meant the read hit a replica before the write arrived.",
      effect: "staleRead"
    },
    question: {
      prompt: "How do we stop users from seeing stale data right after their own write?",
      options: [
        {
          text: "For a short time after a write, read that user's data from the primary ({{read-your-writes|read-your-writes}})",
          correct: true,
          explanation:
            "Routing that user's immediate reads to DB Primary guarantees {{read-your-writes|read-your-writes}} consistency while keeping all other reads on the replicas.",
          tradeoff:
            "Sends a small share of reads to the primary, and if DB Primary goes down, automated {{failover}} must promote a replica."
        },
        {
          text: "Always read every request from the primary",
          correct: false,
          explanation:
            "Throws away the benefit of {{read-replica|read replicas}} and pushes the 90% read load right back onto DB Primary."
        },
        {
          text: "Hope the replicas catch up fast enough",
          correct: false,
          explanation:
            "Not a design—under load, {{replication-lag}} grows and users keep seeing missing updates."
        }
      ]
    },
    learnConcepts: [
      "replication-lag",
      "read-your-writes",
      "failover",
      "multi-leader"
    ]
  },
  {
    id: 4,
    implemented: true,
    title: "Caching",
    focus: ["app2", "db-primary", "replica1", "replica2"],
    intro:
      "Read-your-writes and replicas are in place, yet popular pages still trigger thousands of identical database reads.",
    fix: {
      addNodes: ["cache"],
      addEdges: [
        ["app1", "cache"],
        ["app2", "cache"],
        ["app3", "cache"],
        ["cache", "replica1"],
        ["cache", "replica2"]
      ],
      removeEdges: [
        ["app1", "replica1"],
        ["app2", "replica1"],
        ["app3", "replica1"],
        ["app1", "replica2"],
        ["app2", "replica2"],
        ["app3", "replica2"]
      ]
    },
    fixSummary:
      "An in-memory Cache sits in front of the databases using {{cache-aside}}. Around 80% of reads hit the cache (green) and never touch a DB; misses fetch from replicas and fill the cache.",
    traffic: {
      baseRate: 7,
      incidentRate: 26,
      readRatio: 0.9,
      hitRate: 0.8,
      readYourWrites: true
    },
    incident: {
      title: "Repeated hot reads overwhelm replicas",
      text: "Even with 2 read replicas, the same popular data is read from the DB thousands of times per second. Replicas saturate and {{latency}} spikes.",
      effect: "cacheHotspot"
    },
    question: {
      prompt: "The same popular data is hammering the database over and over. What is the right fix?",
      options: [
        {
          text: "Keep adding more {{read-replica|read replicas}}",
          correct: false,
          explanation:
            "Expensive and wasteful—every replica still repeats the exact same disk/DB work for identical popular reads."
        },
        {
          text: "Put an in-memory cache in front of the DB and use {{cache-aside}}",
          correct: true,
          explanation:
            "Serving hot reads from RAM ({{redis-memcached|Redis / Memcached}}) absorbs ~80% of reads before reaching the DB, slashing {{latency}} and replica load.",
          tradeoff:
            "Introduces {{stale-data}} risk when records change, requiring {{ttl|TTL}} tuning and eviction policies like {{lru|LRU}} or {{lfu|LFU}}."
        },
        {
          text: "Cache data in each app server's local memory",
          correct: false,
          explanation:
            "Breaks {{stateless|statelessness}}—each server caches different data, wastes RAM, and servers disagree after updates."
        }
      ]
    },
    learnConcepts: [
      "cache-hit-miss",
      "cache-aside",
      "read-through",
      "write-through",
      "write-back",
      "write-around",
      "ttl",
      "lru",
      "lfu",
      "fifo",
      "redis-memcached",
      "stale-data"
    ]
  },
  {
    id: 5,
    implemented: true,
    title: "Cache stampede",
    focus: ["app2", "cache", "replica1", "db-primary"],
    intro:
      "The in-memory cache absorbs ~80% of reads, keeping the database replicas calm and fast.",
    fix: {
      updateNodes: {
        cache: { subtitle: "Lock + Jitter TTL" }
      }
    },
    fixEffect: "stampedeCoalesce",
    fixDurationMs: 3200,
    fixSummary:
      "A per-key lock coalesces concurrent misses so only one request queries the DB while others wait briefly, and random {{jitter}} spreads {{ttl|TTLs}} out so keys don't expire together.",
    traffic: {
      baseRate: 8,
      incidentRate: 22,
      readRatio: 0.9,
      hitRate: 0.85,
      readYourWrites: true,
      stampedeLock: false
    },
    postFixTraffic: {
      stampedeLock: true
    },
    incident: {
      title: "Cache stampede on hot key expiry",
      text: "A very popular key's {{ttl|TTL}} expired. Hundreds of requests missed at the exact same instant and stampeded into the database replicas, spiking {{latency}} and errors.",
      effect: "stampede"
    },
    question: {
      prompt: "A hot cache key expires and hundreds of simultaneous misses slam the DB. How do we prevent this?",
      options: [
        {
          text: "Never expire keys in the cache",
          correct: false,
          explanation:
            "Data goes {{stale-data|stale}} forever when records change, and cache memory eventually fills up."
        },
        {
          text: "Buy a much bigger database ({{vertical-scaling}})",
          correct: false,
          explanation:
            "Brute force that hits hardware limits and still leaves the DB exposed to thundering-herd spikes."
        },
        {
          text: "Let only one request refill the key (lock) and add random {{jitter}} to {{ttl|TTLs}}",
          correct: true,
          explanation:
            "Coalescing misses with a lock sends just one query to the DB while waiting requests share the result, and {{jitter}} prevents synchronized expirations.",
          tradeoff:
            "Coalesced callers wait briefly for the single refill, and missing keys still require {{cache-penetration}} guards like a {{bloom-filter}}."
        }
      ]
    },
    learnConcepts: [
      "cache-stampede",
      "cache-penetration",
      "bloom-filter",
      "jitter"
    ]
  },
  {
    id: 6,
    implemented: true,
    title: "Sharding",
    focus: ["app2", "cache", "db-primary", "replica2"],
    intro:
      "Caching with stampede protection keeps reads fast, while total data size and write volume continue to climb.",
    fix: {
      addNodes: ["shard-router", "shard-a", "shard-b", "shard-c"],
      removeNodes: ["db-primary", "replica1", "replica2"],
      addEdges: [
        ["app1", "shard-router"],
        ["app2", "shard-router"],
        ["app3", "shard-router"],
        ["cache", "shard-router"],
        ["shard-router", "shard-a"],
        ["shard-router", "shard-b"],
        ["shard-router", "shard-c"]
      ],
      removeEdges: [
        ["app1", "db-primary"],
        ["app2", "db-primary"],
        ["app3", "db-primary"],
        ["cache", "replica1"],
        ["cache", "replica2"],
        ["db-primary", "replica1"],
        ["db-primary", "replica2"]
      ]
    },
    fixSummary:
      "The single primary and its replicas are replaced by a Shard Router and 3 independent shards (A, B, C). Writes and cache misses route by hash(key) mod 3 across the shards.",
    traffic: {
      baseRate: 9,
      incidentRate: 24,
      readRatio: 0.45,
      hitRate: 0.85,
      readYourWrites: false,
      stampedeLock: true
    },
    postFixTraffic: {
      readRatio: 0.65
    },
    incident: {
      title: "Single primary write bottleneck",
      text: "Total data and write volume exceeded what one DB Primary can handle. Read replicas cannot scale writes, so writes queue up and DB Primary goes down.",
      effect: "writeOverload"
    },
    question: {
      prompt: "Writes and total data size have outgrown a single primary database. What is the fix?",
      options: [
        {
          text: "Split the data across several databases with a {{shard-key}} ({{sharding}})",
          correct: true,
          explanation:
            "{{hash-sharding|Hash sharding}} distributes both storage and write load across independent shards so writes scale horizontally.",
          tradeoff:
            "Complicates {{cross-shard-joins|cross-shard joins}} and multi-row transactions, risks {{hot-shard|hot shards}} on skewed keys, and makes adding shards later harder."
        },
        {
          text: "Add more {{read-replica|read replicas}}",
          correct: false,
          explanation:
            "Read replicas only help reads—every write still has to pass through the single DB Primary."
        },
        {
          text: "Keep upgrading the single primary ({{vertical-scaling}})",
          correct: false,
          explanation:
            "Hits hardware limits, gets hugely expensive, and leaves writes on a single {{spof|SPOF}}."
        }
      ]
    },
    learnConcepts: [
      "sharding",
      "shard-key",
      "range-sharding",
      "hash-sharding",
      "directory-sharding",
      "hot-shard",
      "cross-shard-joins"
    ]
  },
  {
    id: 7,
    implemented: true,
    title: "Consistent hashing",
    focus: ["shard-router", "shard-a", "shard-b", "shard-c"],
    intro:
      "Three shards (A, B, C) are routed by hash(key) mod 3, and traffic growth now requires adding a 4th shard.",
    fix: {
      addNodes: ["shard-d"],
      addEdges: [["shard-router", "shard-d"]],
      updateNodes: {
        "shard-router": { subtitle: "Consistent hash ring" }
      }
    },
    widget: "hashRing",
    fixSummary:
      "Consistent hashing places Shard A–D onto a {{hash-ring}} (with {{virtual-nodes|virtual nodes}}). Adding a 4th shard now moves only ~K/4 keys instead of remapping almost everything.",
    traffic: {
      baseRate: 9,
      incidentRate: 20,
      readRatio: 0.65,
      hitRate: 0.85,
      readYourWrites: false,
      stampedeLock: true
    },
    incident: {
      title: "Modulo resharding remaps almost every key",
      text: "Switching from hash(key) mod 3 to mod 4 changed where ~75% of keys live. Cache misses and massive data movement overwhelmed the shards.",
      effect: "remapKeys"
    },
    question: {
      prompt: "Adding a 4th shard with hash(key) mod N remapped almost every key. How do we scale shards smoothly?",
      options: [
        {
          text: "Switch to {{range-sharding}}",
          correct: false,
          explanation:
            "Range sharding causes {{hot-shard|hotspots}} on recent keys and does not solve automatic minimal rebalancing."
        },
        {
          text: "Use {{consistent-hashing}} so only ~K/N keys move",
          correct: true,
          explanation:
            "Mapping shards and keys onto a {{hash-ring}} keeps key movement local (~K/N keys) when adding or removing a shard, and {{virtual-nodes}} keep load even.",
          tradeoff:
            "Requires maintaining ring metadata (and virtual node mappings), which is slightly more complex than simple modulo math."
        },
        {
          text: "Run the big migration at night and accept downtime",
          correct: false,
          explanation:
            "Avoids the real architectural problem—every future shard addition or node failure would still cause huge data shuffles and downtime."
        }
      ]
    },
    learnConcepts: [
      "consistent-hashing",
      "hash-ring",
      "virtual-nodes"
    ]
  },
  {
    id: 8,
    implemented: true,
    title: "Message queue",
    focus: ["app2", "app3", "shard-router"],
    intro:
      "Consistent hashing scales all 4 shards smoothly, while new features like user signup send emails and resize profile images.",
    fix: {
      addNodes: ["queue", "workers"],
      addEdges: [
        ["app1", "queue"],
        ["app2", "queue"],
        ["app3", "queue"],
        ["queue", "workers"]
      ]
    },
    fixSummary:
      "Slow background tasks now flow into a Message Queue and are processed asynchronously by Workers. App servers reply fast in milliseconds.",
    traffic: {
      baseRate: 9,
      incidentRate: 22,
      readRatio: 0.65,
      hitRate: 0.85,
      readYourWrites: false,
      stampedeLock: true,
      asyncRate: 0.35
    },
    incident: {
      title: "Synchronous tasks block signup requests",
      text: "Signup runs 'send email' and 'resize image' directly inside the HTTP request. Responses take seconds, and a traffic spike overwhelms all app servers.",
      effect: "slowRequests"
    },
    question: {
      prompt: "Slow email and image-resizing work inside requests causes timeouts during spikes. What should we change?",
      options: [
        {
          text: "Increase the HTTP request timeout",
          correct: false,
          explanation:
            "Users still wait seconds for a response, and hanging connections still tie up app server threads."
        },
        {
          text: "Add more app servers ({{horizontal-scaling}})",
          correct: false,
          explanation:
            "The slow work is still inside the request path, so users stay blocked and spikes still exhaust resources."
        },
        {
          text: "Put slow work on a {{message-queue}} processed by workers",
          correct: true,
          explanation:
            "Decoupling with the {{producer-consumer}} pattern lets app servers answer immediately while workers drain jobs at a steady pace ({{backpressure}}).",
          tradeoff:
            "Introduces eventual consistency (emails/images finish moments later) plus queue monitoring and a {{dead-letter-queue}} for failed jobs."
        }
      ]
    },
    learnConcepts: [
      "message-queue",
      "producer-consumer",
      "queue-vs-pubsub",
      "ordering",
      "dead-letter-queue",
      "backpressure",
      "kafka-rabbitmq-sqs"
    ]
  },
  {
    id: 9,
    implemented: true,
    title: "Duplicate processing",
    focus: ["app3", "queue", "workers"],
    intro:
      "Background jobs now flow reliably from the Message Queue to Workers with fast API responses.",
    fix: {
      addNodes: ["processed-ids"],
      addEdges: [["workers", "processed-ids"]]
    },
    fixSummary:
      "A Processed IDs store sits next to Workers. Each job carries an {{idempotency-key}}, so any redelivered duplicate is recognized and safely skipped.",
    traffic: {
      baseRate: 9,
      incidentRate: 12,
      readRatio: 0.65,
      hitRate: 0.85,
      asyncRate: 0.4,
      dedupeEnabled: false
    },
    postFixTraffic: {
      dedupeEnabled: true
    },
    incident: {
      title: "Payment job processed twice",
      text: "A worker finished a payment job, but its ack was lost. With {{at-least-once}} delivery, the queue redelivered the job and charged the customer twice.",
      effect: "duplicateMessage"
    },
    question: {
      prompt: "A lost ack caused the queue to redeliver a payment job and double-charge a user. How do we prevent this?",
      options: [
        {
          text: "Switch to {{at-most-once}} delivery",
          correct: false,
          explanation:
            "If a worker crashes or a packet drops, messages are permanently lost—unacceptable for payments."
        },
        {
          text: "Make consumers {{idempotent}} with a unique {{idempotency-key}}",
          correct: true,
          explanation:
            "Combining {{at-least-once}} delivery with a Processed IDs lookup ensures duplicates are recognized and skipped ({{exactly-once|effectively-once}}).",
          tradeoff:
            "Requires storing and indexing processed keys (with a TTL or {{upsert}}) atomically alongside the work."
        },
        {
          text: "Ignore occasional duplicate messages",
          correct: false,
          explanation:
            "Real money and customer trust are at stake—double-charging leads to refunds and chargebacks."
        }
      ]
    },
    learnConcepts: [
      "at-most-once",
      "at-least-once",
      "exactly-once",
      "idempotent",
      "idempotency-key",
      "upsert"
    ]
  },
  {
    id: 10,
    implemented: true,
    title: "Network partition (CAP)",
    focus: ["shard-router", "shard-a", "shard-b", "shard-c", "shard-d"],
    intro:
      "Idempotent workers keep background jobs safe while shards serve traffic across multiple data centers.",
    fix: {},
    showPartitionLine: true,
    widget: "capToggle",
    fixSummary:
      "During a {{partition}}, you choose per feature: Payments (CP) rejects requests on the split side to protect correctness; Likes (AP) keeps answering with possibly stale data.",
    traffic: {
      baseRate: 9,
      incidentRate: 11,
      readRatio: 0.7,
      hitRate: 0.85,
      asyncRate: 0.3,
      dedupeEnabled: true
    },
    incident: {
      title: "Network partition between data centers",
      text: "The link between data centers broke, isolating shards. You must choose between refusing requests or serving potentially stale data.",
      effect: "partition"
    },
    question: {
      prompt: "A network partition splits our shards so they cannot sync. What is the right architectural choice?",
      options: [
        {
          text: "Decide per feature: {{cp-vs-ap|CP}} for payments, {{cp-vs-ap|AP}} for likes and feeds",
          correct: true,
          explanation:
            "Per the {{cap-theorem}}, partitions force a trade-off: {{strong-consistency}} (CP) for money transfers, and {{availability}} with {{eventual-consistency}} (AP) for social feeds.",
          tradeoff:
            "CP features reject some users during splits; AP features require tolerating or reconciling stale writes later."
        },
        {
          text: "Guarantee consistency, availability, and partition tolerance all at once",
          correct: false,
          explanation:
            "Mathematically impossible under the {{cap-theorem}} while a {{partition}} is active."
        },
        {
          text: "Block all features completely until the network heals",
          correct: false,
          explanation:
            "Causes an unnecessary total outage for features like feeds and likes that can safely degrade to {{eventual-consistency}}."
        }
      ]
    },
    learnConcepts: [
      "cap-theorem",
      "partition",
      "cp-vs-ap",
      "pacelc",
      "strong-consistency",
      "eventual-consistency",
      "acid-c-vs-cap-c"
    ]
  },
  {
    id: 11,
    implemented: true,
    title: "Abuse and overload",
    focus: ["clients", "lb", "app1", "app2", "app3"],
    intro:
      "The network is healthy and every feature uses the right CAP trade-off—until traffic suddenly explodes.",
    fix: {
      addNodes: ["gateway"],
      addEdges: [
        ["clients", "gateway"],
        ["gateway", "lb"]
      ],
      removeEdges: [["clients", "lb"]]
    },
    widget: "tokenBucket",
    fixSummary:
      "An {{api-gateway}} with {{rate-limiting}} sits in front of the Load Balancer. Excess bot requests are turned away at the edge with {{http-429|HTTP 429}}, keeping backend services healthy.",
    traffic: {
      baseRate: 10,
      incidentRate: 36,
      readRatio: 0.7,
      hitRate: 0.85,
      asyncRate: 0.3,
      dedupeEnabled: true,
      rateLimitActive: false
    },
    postFixTraffic: {
      baseRate: 15,
      rateLimitActive: true
    },
    incident: {
      title: "Bot flood overwhelms the system",
      text: "A bot launched a massive flood of requests. Real users are experiencing slow responses and errors across the load balancer and app servers.",
      effect: "botFlood"
    },
    question: {
      prompt: "A bot flood is saturating our servers and hurting real users. How should we stop it?",
      options: [
        {
          text: "Keep adding more app servers forever",
          correct: false,
          explanation:
            "Wastes cloud spend serving abusive traffic, and downstream databases still get overwhelmed."
        },
        {
          text: "Block all incoming traffic during the spike",
          correct: false,
          explanation:
            "Shuts out legitimate customers along with the bot, turning abuse into a self-inflicted outage."
        },
        {
          text: "{{rate-limiting|Rate limit}} per user or IP at an {{api-gateway}} (return {{http-429|429}})",
          correct: true,
          explanation:
            "Dropping excess bursts at the {{api-gateway}} with a {{token-bucket}} protects all backend tiers while letting normal users through.",
          tradeoff:
            "Adds an edge hop and requires shared counter state (e.g., Redis); strict limits must avoid blocking legitimate bursts."
        }
      ]
    },
    learnConcepts: [
      "rate-limiting",
      "api-gateway",
      "reverse-proxy",
      "token-bucket",
      "leaky-bucket",
      "fixed-window",
      "sliding-window",
      "http-429"
    ]
  },
  {
    id: 12,
    implemented: true,
    title: "Failing dependency",
    focus: ["app1", "app2", "cache", "payment-api"],
    intro:
      "The API Gateway blocks bot abuse at the edge, and app servers call a third-party Payment API during checkout.",
    setup: {
      addNodes: ["payment-api"],
      addEdges: [
        ["app1", "payment-api"],
        ["app2", "payment-api"]
      ]
    },
    fix: {
      highlightEdges: [["app1", "payment-api"]],
      edgeLabel: "Circuit breaker",
      updateNodes: {
        "payment-api": { subtitle: "CB: Closed / Open / Half-Open" }
      }
    },
    fixEffect: "circuitBreakerCycle",
    fixDurationMs: 3600,
    widget: "circuitBreaker",
    fixSummary:
      "Outbound calls now enforce {{timeouts}}, capped {{retries-backoff|retries with backoff + jitter}}, and a {{circuit-breaker}} that trips Open to serve fast fallbacks when Payment API degrades.",
    traffic: {
      baseRate: 11,
      incidentRate: 16,
      readRatio: 0.7,
      hitRate: 0.85,
      asyncRate: 0.3,
      dedupeEnabled: true,
      rateLimitActive: true,
      paymentCallRate: 0.28
    },
    incident: {
      title: "Slow Payment API stalls app servers",
      text: "The third-party Payment API became very slow. App servers wait on it, threads pile up, immediate retries pile on, and the whole system slows down.",
      effect: "slowDependency"
    },
    question: {
      prompt: "A third-party Payment API slows to a crawl and causes app server threads to pile up. What is the fix?",
      options: [
        {
          text: "Retry immediately and as often as possible",
          correct: false,
          explanation:
            "Creates a retry storm that hammers the struggling Payment API even harder and keeps threads blocked."
        },
        {
          text: "{{timeouts|Timeouts}}, {{retries-backoff|retries with backoff + jitter}}, and a {{circuit-breaker}}",
          correct: true,
          explanation:
            "Timeouts cap wait time, backoff + jitter avoids retry storms on {{idempotent}} calls, and a {{circuit-breaker}} fails fast with a fallback while the dependency recovers.",
          tradeoff:
            "Users see temporary fallback checkout behavior while Open, and timeout/error thresholds need careful tuning."
        },
        {
          text: "Add more app servers ({{horizontal-scaling}})",
          correct: false,
          explanation:
            "All new app servers would also hang waiting on the slow Payment API."
        }
      ]
    },
    learnConcepts: [
      "timeouts",
      "retries-backoff",
      "circuit-breaker",
      "redundancy-failover"
    ]
  },
  {
    id: 13,
    implemented: true,
    title: "Global users and the CDN",
    focus: ["clients", "clients-far", "gateway", "lb"],
    intro:
      "Your architecture handles failures and spikes smoothly, and users on another continent are now joining.",
    setup: {
      addNodes: ["clients-far"],
      addEdges: [["clients-far", "gateway"]]
    },
    fix: {
      addNodes: ["cdn"],
      removeEdges: [["clients-far", "gateway"]],
      addEdges: [
        ["clients-far", "cdn"],
        ["cdn", "gateway"]
      ]
    },
    fixSummary:
      "A CDN Edge node now sits near Global Users. Static asset requests (grey) stop fast at the edge, while dynamic API calls continue to the origin.",
    traffic: {
      baseRate: 11,
      incidentRate: 12,
      readRatio: 0.7,
      hitRate: 0.85,
      asyncRate: 0.3,
      dedupeEnabled: true,
      rateLimitActive: true,
      paymentCallRate: 0.25,
      cdnHitRate: 0.65
    },
    incident: {
      title: "High latency for global users",
      text: "Users on another continent wait seconds for images and scripts even though every backend server is healthy. Physical distance (~150 ms round trip) dominates.",
      effect: "farAwayLatency"
    },
    question: {
      prompt: "Far-away users wait a long time for images and scripts while all backend tiers are healthy. What fixes distance latency?",
      options: [
        {
          text: "Serve static files from a {{cdn}} near users",
          correct: true,
          explanation:
            "{{edge-caching|Edge caching}} serves static assets from nearby PoPs in ~10–20 ms instead of crossing oceans to the origin ({{latency-numbers}}).",
          tradeoff:
            "Adds CDN bandwidth cost and requires cache-busting filenames or invalidation when static assets update ({{pull-vs-push-cdn}})."
        },
        {
          text: "Add more app servers ({{horizontal-scaling}})",
          correct: false,
          explanation:
            "Speed-of-light travel across continents is the bottleneck, not app server CPU capacity."
        },
        {
          text: "Make the origin Redis cache bigger",
          correct: false,
          explanation:
            "Even a 100% cache hit in Redis still lives far away on the origin continent."
        }
      ]
    },
    learnConcepts: [
      "cdn",
      "edge-caching",
      "pull-vs-push-cdn",
      "latency-numbers"
    ]
  }
];

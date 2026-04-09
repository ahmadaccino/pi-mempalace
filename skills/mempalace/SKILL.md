---
name: mempalace
description: Use when the user asks about past conversations, decisions, project history, debugging sessions, or anything that requires long-term memory. Also use when asked to remember, save, store, or recall information across sessions. Triggers on "what did we decide", "remember this", "what happened with", "save this to memory", "search my history", "mine my project".
---

# MemPalace — Persistent AI Memory

You have access to MemPalace, a local AI memory system that stores conversation history and project knowledge in a navigable palace structure.

## When to use MemPalace

- User asks about **past decisions, conversations, or project history** → `mempalace_search`
- User asks you to **remember something** → `mempalace_add`
- User wants to **ingest a project or chat exports** → `mempalace_mine`
- Start of a session where **context matters** → `mempalace_wakeup`
- User asks **"what's in my memory?"** → `mempalace_status`
- User asks about **entity relationships or timelines** → `mempalace_kg_query` / `mempalace_kg_timeline`

## Palace structure

- **Wings** — people or projects (e.g., `wing_kai`, `wing_driftwood`)
- **Halls** — memory types: `hall_facts`, `hall_events`, `hall_discoveries`, `hall_preferences`, `hall_advice`
- **Rooms** — specific topics (e.g., `auth-migration`, `graphql-switch`)
- **Tunnels** — cross-wing connections (same room in different wings)

## Search tips

1. Start broad: `mempalace_search({ query: "auth decisions" })`
2. Narrow with wing: `mempalace_search({ query: "auth", wing: "driftwood" })`
3. Narrow with room: `mempalace_search({ query: "auth", room: "auth-migration" })`

## Workflow

1. At session start, consider calling `mempalace_wakeup` to load identity + critical facts
2. When the user asks about history, search first — don't guess
3. After important decisions or breakthroughs, offer to save them with `mempalace_add`
4. Use the knowledge graph for entity relationships and timelines

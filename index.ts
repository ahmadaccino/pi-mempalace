/**
 * pi-mempalace — MemPalace integration for Pi coding agent
 *
 * Gives your AI persistent memory across sessions using MemPalace's
 * palace-based organization (wings, halls, rooms, closets, drawers).
 * Everything runs locally — no API keys, no cloud, no data leaving your machine.
 *
 * Prerequisites:
 *   pip install mempalace
 *   mempalace init ~/your-project
 *
 * Install:
 *   pi install git:github.com/ahmadaccino/pi-mempalace
 */

import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { Type } from "@sinclair/typebox";

// Find the mempalace binary — check PATH first, then common pip install locations
async function findBinary(pi: ExtensionAPI, name: string, fallbackPaths: string[]): Promise<string> {
  const which = await pi.exec("which", [name], { timeout: 3000 });
  if (which.code === 0 && which.stdout.trim()) {
    return which.stdout.trim();
  }
  for (const p of fallbackPaths) {
    const test = await pi.exec("test", ["-x", p], { timeout: 1000 });
    if (test.code === 0) return p;
  }
  return name; // fall back to bare name, let it fail with a clear error
}

export default function mempalaceExtension(pi: ExtensionAPI) {
  let MEMPALACE_BIN = "mempalace";
  let PYTHON_BIN = "python3";

  // Resolve binary paths on startup
  async function resolveBinaries() {
    MEMPALACE_BIN = await findBinary(pi, "mempalace", [
      `${process.env.HOME}/Library/Python/3.9/bin/mempalace`,
      `${process.env.HOME}/Library/Python/3.10/bin/mempalace`,
      `${process.env.HOME}/Library/Python/3.11/bin/mempalace`,
      `${process.env.HOME}/Library/Python/3.12/bin/mempalace`,
      `${process.env.HOME}/Library/Python/3.13/bin/mempalace`,
      `${process.env.HOME}/.local/bin/mempalace`,
      "/usr/local/bin/mempalace",
      "/opt/homebrew/bin/mempalace",
    ]);
    PYTHON_BIN = await findBinary(pi, "python3", [
      "/opt/homebrew/bin/python3",
      "/usr/local/bin/python3",
      "/usr/bin/python3",
    ]);
  }

  // Helper: run mempalace CLI commands
  async function runMempalace(
    args: string[],
    signal?: AbortSignal,
    timeout = 30000,
  ): Promise<{ stdout: string; stderr: string; code: number | null }> {
    return pi.exec(MEMPALACE_BIN, args, { signal, timeout });
  }

  // Helper: run Python code against mempalace API
  async function runPython(
    code: string,
    signal?: AbortSignal,
    timeout = 30000,
  ): Promise<{ stdout: string; stderr: string; code: number | null }> {
    return pi.exec(PYTHON_BIN, ["-c", code], { signal, timeout });
  }

  // ─── Search ────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_search",
    label: "MemPalace Search",
    description:
      "Search your conversation memories and project knowledge stored in MemPalace. " +
      "Performs semantic search across all stored memories — decisions, debugging sessions, " +
      "architecture debates, preferences. Use wing/room filters to narrow results.",
    promptSnippet: "Search conversation memories and project knowledge in MemPalace",
    promptGuidelines: [
      "Use mempalace_search when the user asks about past decisions, conversations, debugging sessions, or project history.",
      "Use wing to narrow search to a specific person or project, room for a specific topic.",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Semantic search query (e.g., 'why did we switch to GraphQL')" }),
      wing: Type.Optional(Type.String({ description: "Filter to a specific wing (person or project)" })),
      room: Type.Optional(Type.String({ description: "Filter to a specific room (topic)" })),
    }),
    async execute(_toolCallId, params, signal) {
      const args = ["search", params.query];
      if (params.wing) args.push("--wing", params.wing);
      if (params.room) args.push("--room", params.room);
      const result = await runMempalace(args, signal);

      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error searching MemPalace:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "No results found." }],
        details: { query: params.query, wing: params.wing, room: params.room },
      };
    },
  });

  // ─── Status ────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_status",
    label: "MemPalace Status",
    description: "Get an overview of your MemPalace — wings, rooms, memory counts, and configuration.",
    promptSnippet: "Get MemPalace overview (wings, rooms, counts)",
    parameters: Type.Object({}),
    async execute(_toolCallId, _params, signal) {
      const result = await runMempalace(["status"], signal);
      if (result.code !== 0) {
        return {
          content: [
            {
              type: "text",
              text: `MemPalace not found or not initialized.\n${result.stderr}\n\nRun: pip install mempalace && mempalace init <dir>`,
            },
          ],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout }],
        details: {},
      };
    },
  });

  // ─── Wake-up ───────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_wakeup",
    label: "MemPalace Wake-up",
    description:
      "Load your MemPalace identity and critical facts (L0 + L1 context, ~170 tokens). " +
      "Gives you awareness of the user's team, projects, and preferences.",
    promptSnippet: "Load MemPalace identity and critical facts (~170 tokens)",
    parameters: Type.Object({
      wing: Type.Optional(Type.String({ description: "Load context for a specific wing/project" })),
    }),
    async execute(_toolCallId, params, signal) {
      const args = ["wake-up"];
      if (params.wing) args.push("--wing", params.wing);
      const result = await runMempalace(args, signal);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout }],
        details: {},
      };
    },
  });

  // ─── Mine ──────────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_mine",
    label: "MemPalace Mine",
    description:
      "Ingest files into MemPalace. Supports project files (code, docs) and conversation " +
      "exports (Claude, ChatGPT, Slack). Everything stays local on your machine.",
    promptSnippet: "Ingest files or conversations into MemPalace",
    parameters: Type.Object({
      directory: Type.String({ description: "Directory to mine" }),
      mode: Type.Optional(
        Type.String({ description: "Mining mode: 'projects' (default), 'convos', or 'general'" }),
      ),
      wing: Type.Optional(Type.String({ description: "Tag with a wing name" })),
      extract: Type.Optional(
        Type.String({ description: "For convos mode: 'general' to auto-classify into decisions, milestones, etc." }),
      ),
    }),
    async execute(_toolCallId, params, signal) {
      const args = ["mine", params.directory];
      if (params.mode) args.push("--mode", params.mode);
      if (params.wing) args.push("--wing", params.wing);
      if (params.extract) args.push("--extract", params.extract);
      const result = await runMempalace(args, signal, 120000);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error mining:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "Mining complete." }],
        details: { directory: params.directory, mode: params.mode },
      };
    },
  });

  // ─── Add Memory ────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_add",
    label: "MemPalace Add Memory",
    description: "Store a new memory (drawer) in MemPalace with wing/room/hall metadata.",
    promptSnippet: "Store a new memory in MemPalace",
    parameters: Type.Object({
      content: Type.String({ description: "The verbatim content to store" }),
      wing: Type.Optional(Type.String({ description: "Wing to file under (person or project)" })),
      room: Type.Optional(Type.String({ description: "Room to file under (topic)" })),
      hall: Type.Optional(
        Type.String({ description: "Hall type: facts, events, discoveries, preferences, advice" }),
      ),
    }),
    async execute(_toolCallId, params, signal) {
      // Use Python API for safe content handling
      const escaped = params.content
        .replace(/\\/g, "\\\\")
        .replace(/'/g, "\\'")
        .replace(/\n/g, "\\n");
      const pyCode = [
        "from mempalace.searcher import add_to_palace",
        `add_to_palace(`,
        `    content='${escaped}',`,
        params.wing ? `    wing='${params.wing}',` : "",
        params.room ? `    room='${params.room}',` : "",
        params.hall ? `    hall='${params.hall}',` : "",
        `)`,
        `print('Memory stored.')`,
      ]
        .filter(Boolean)
        .join("\n");

      const result = await runPython(pyCode, signal);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error adding memory:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "Memory stored." }],
        details: { wing: params.wing, room: params.room, hall: params.hall },
      };
    },
  });

  // ─── Knowledge Graph Query ─────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_kg_query",
    label: "MemPalace KG Query",
    description:
      "Query the MemPalace knowledge graph for entity relationships with optional time filtering.",
    promptSnippet: "Query MemPalace knowledge graph for entity relationships",
    parameters: Type.Object({
      entity: Type.String({ description: "Entity to query (e.g., 'Kai', 'auth-migration')" }),
      as_of: Type.Optional(Type.String({ description: "Query as of date (YYYY-MM-DD)" })),
    }),
    async execute(_toolCallId, params, signal) {
      const asOfArg = params.as_of ? `, as_of='${params.as_of}'` : "";
      const pyCode = [
        "from mempalace.knowledge_graph import KnowledgeGraph",
        "kg = KnowledgeGraph()",
        `results = kg.query_entity('${params.entity}'${asOfArg})`,
        "for r in results:",
        "    print(r)",
      ].join("\n");
      const result = await runPython(pyCode, signal);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error querying KG:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "No results." }],
        details: { entity: params.entity },
      };
    },
  });

  // ─── Knowledge Graph Timeline ──────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_kg_timeline",
    label: "MemPalace KG Timeline",
    description: "Get a chronological timeline of an entity from the knowledge graph.",
    promptSnippet: "Get chronological entity timeline from MemPalace knowledge graph",
    parameters: Type.Object({
      entity: Type.String({ description: "Entity to get timeline for" }),
    }),
    async execute(_toolCallId, params, signal) {
      const pyCode = [
        "from mempalace.knowledge_graph import KnowledgeGraph",
        "kg = KnowledgeGraph()",
        `timeline = kg.timeline('${params.entity}')`,
        "for entry in timeline:",
        "    print(entry)",
      ].join("\n");
      const result = await runPython(pyCode, signal);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "No timeline entries." }],
        details: { entity: params.entity },
      };
    },
  });

  // ─── Compress ──────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "mempalace_compress",
    label: "MemPalace Compress",
    description: "Compress drawers in a wing using AAAK dialect for token-efficient storage.",
    promptSnippet: "Compress MemPalace drawers with AAAK dialect",
    parameters: Type.Object({
      wing: Type.String({ description: "Wing to compress" }),
    }),
    async execute(_toolCallId, params, signal) {
      const result = await runMempalace(["compress", "--wing", params.wing], signal, 60000);
      if (result.code !== 0) {
        return {
          content: [{ type: "text", text: `Error:\n${result.stderr}` }],
          isError: true,
        };
      }
      return {
        content: [{ type: "text", text: result.stdout || "Compression complete." }],
        details: { wing: params.wing },
      };
    },
  });

  // ─── Session start: resolve binaries + status ──────────────────────────────
  pi.on("session_start", async (event, ctx) => {
    if (event.reason === "startup" || event.reason === "new" || event.reason === "reload") {
      await resolveBinaries();
      const check = await pi.exec("test", ["-x", MEMPALACE_BIN], { timeout: 3000 });
      if (check.code === 0) {
        ctx.ui.setStatus("mempalace", "🏛️ MemPalace");
      }
    }
  });

  // ─── /mempalace command ────────────────────────────────────────────────────
  pi.registerCommand("mempalace", {
    description: "Show MemPalace status",
    handler: async (_args, ctx) => {
      const result = await runMempalace(["status"]);
      if (result.code !== 0) {
        ctx.ui.notify("MemPalace not found. Run: pip install mempalace", "error");
        return;
      }
      ctx.ui.notify(result.stdout.slice(0, 600), "info");
    },
  });
}

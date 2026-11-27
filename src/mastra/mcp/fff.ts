import { MCPClient } from "@mastra/mcp";

const mcpUrl = new URL(process.env.FFF_MCP_URL ?? "http://127.0.0.1:8080/mcp");

export const fffMcp = new MCPClient({
  id: "fire-free-forest",
  clientInfo: { name: "fff-data-analyst", version: "1.0.0" },
  servers: {
    fff: {
      url: mcpUrl,
      protocolVersion: "legacy",
      requestInit: {
        headers: {
          Authorization: `Bearer ${process.env.MCP_API_KEY ?? ""}`,
        },
      },
      allowedHosts: [mcpUrl.host],
      timeout: 20_000,
      connectTimeout: 10_000,
      forwardInstructions: false,
    },
  },
});

type FffTools = Awaited<ReturnType<typeof fffMcp.listTools>>;

let cachedTools: FffTools | undefined;
let pendingTools: Promise<FffTools> | undefined;

/**
 * Lazy tool loader so Studio can boot while the Go API is down. `listTools()`
 * swallows per-server failures and returns an empty record, so discovery uses
 * `listToolsWithErrors()` and only caches a non-empty result; otherwise the
 * next request retries.
 */
export async function getFffTools(): Promise<FffTools> {
  if (cachedTools) return cachedTools;
  pendingTools ??= fffMcp
    .listToolsWithErrors()
    .then(({ tools, errors, errorDetails }) => {
      const failed = Object.keys(errors);
      if (failed.length > 0) {
        console.error("[mcp:discovery]", errors, errorDetails);
        throw new Error(`MCP discovery failed for: ${failed.join(", ")}`);
      }
      if (Object.keys(tools).length === 0) {
        throw new Error("MCP discovery returned no tools");
      }
      cachedTools = tools;
      return tools;
    })
    .finally(() => {
      pendingTools = undefined;
    });
  return pendingTools;
}

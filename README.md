# agent

Welcome to your new [Mastra](https://mastra.ai) project! We're excited to see what you build.

This project provides **FFF Data Analyst**, a read-only Mastra agent for analyzing Fire Free Forest devices, telemetry, events, and commands through the Go backend's MCP tools.

## Features

- A single data-analyst agent registered as `dataAnalyst` (`fff-data-analyst`)
- Read-only MCP tools from the FFF Go backend
- Conversation memory and generated thread titles
- Local libSQL storage and DuckDB observability, with optional Turso storage
- A bundled Mastra skill that helps coding agents use current Mastra APIs

## Get started

Set these in `.env`, then run:

```shell
PRIVATE_GATEWAY_BASE_URL=https://your-endpoint/v1
PRIVATE_GATEWAY_API_KEY=your-key
PRIVATE_GATEWAY_MODELS=cmc/Qwen/Qwen3.7-Flash

FFF_MCP_URL=http://127.0.0.1:8080/mcp
MCP_API_KEY=replace-with-mcp-token
```

The agent talks to any OpenAI-compatible endpoint through the custom model gateway in `src/mastra/gateways/private-gateway.ts`, registered in `src/mastra/index.ts`. Model IDs use the `private/my-provider/<model>` form.

```shell
bun run dev
```

Open [http://localhost:4111](http://localhost:4111) in your browser to access [Mastra Studio](https://mastra.ai/docs/studio/overview).

Select **FFF Data Analyst** in Mastra Studio and try one of these prompts:

- `Ringkas kondisi semua perangkat 24 jam terakhir.`
- `Event aktif paling kritis apa saja?`
- `Bandingkan level asap pagi vs siang hari ini.`
- `Kenapa perangkat FFF-001 offline?`

## Storage

The default `file:./mastra.db` database stores agent memory locally. To use Turso, set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in `.env`.

## Making it yours

- Edit `src/mastra/agents/data-analyst.ts` to change the model, instructions, or memory.
- Edit `src/mastra/agents/prompts/data-analyst.ts` to customize the system prompt.
- Edit `src/mastra/mcp/fff.ts` to change the MCP connection or add tools.
- Edit `src/mastra/index.ts` to change storage and observability.

## Learn more

To learn more about Mastra, visit our [documentation](https://mastra.ai/docs/). If you're new to AI agents, check out our [course](https://mastra.ai/learn) and [YouTube videos](https://youtube.com/@mastra-ai). You can also join our [Discord](https://discord.gg/mastra-ai) community to get help and share your projects.

## Deploy to the Mastra platform

The [Mastra platform](https://projects.mastra.ai) provides two products for deploying and managing AI applications built with the Mastra framework. Learn more in the [Mastra platform documentation](https://mastra.ai/docs/mastra-platform/overview).

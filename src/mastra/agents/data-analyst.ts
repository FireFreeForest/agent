import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { getDefaultModelId } from '../gateways/private-gateway';
import { getFffTools } from '../mcp/fff';
import { dataAnalystPrompt } from './prompts/data-analyst';

const model = getDefaultModelId();

export const dataAnalyst = new Agent({
  id: 'fff-data-analyst',
  name: 'FFF Data Analyst',
  description:
    'Analis data read-only untuk perangkat, telemetri, event, dan command Fire Free Forest.',
  metadata: {
    suggestedPrompts: [
      'Ringkas kondisi semua perangkat 24 jam terakhir.',
      'Event aktif paling kritis apa saja?',
      'Bandingkan level asap pagi vs siang hari ini.',
      'Kenapa perangkat FFF-001 offline?',
    ],
  },
  instructions: () => dataAnalystPrompt(new Date().toISOString()),
  model,
  tools: () => getFffTools(),
  memory: new Memory({
    options: {
      generateTitle: true,
      observationalMemory: {
        model,
      },
    },
  }),
  defaultOptions: {
    maxSteps: 12,
  },
  hooks: {
    beforeToolCall: ({ toolName, input }) => {
      console.log('[mcp]', toolName, input);
    },
    afterToolCall: ({ toolName, error }) => {
      if (error) console.error('[mcp:error]', toolName, error);
    },
  },
});

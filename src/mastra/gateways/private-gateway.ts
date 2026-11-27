import { createOpenAICompatible } from '@ai-sdk/openai-compatible-v5';
import { MastraModelGateway, type GatewayLanguageModel, type ProviderConfig } from '@mastra/core/llm';

const PROVIDER_ID = 'my-provider';
const DEFAULT_MODEL = 'cmc/Qwen/Qwen3.7-Flash';

export function getPrivateGatewayId(): string {
  return process.env.PRIVATE_GATEWAY_ID ?? 'private';
}

export function getPrivateGatewayModels(): string[] {
  const models = process.env.PRIVATE_GATEWAY_MODELS?.split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return models?.length ? models : [DEFAULT_MODEL];
}

export function getDefaultModelId(): string {
  return `${getPrivateGatewayId()}/${PROVIDER_ID}/${getPrivateGatewayModels()[0]}`;
}

/**
 * Warns when a configured model ID is not in the endpoint's `/v1/models` catalog.
 * These endpoint catalogs are case-sensitive, and a mismatch surfaces later as a
 * confusing upstream provider error instead of a clear "model not found".
 */
export async function validatePrivateGatewayModels(): Promise<void> {
  const baseURL = process.env.PRIVATE_GATEWAY_BASE_URL;
  const apiKey = process.env.PRIVATE_GATEWAY_API_KEY;
  if (!baseURL || !apiKey) return;

  let catalog: string[];
  try {
    const response = await fetch(`${baseURL.replace(/\/+$/, '')}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return;
    const body = (await response.json()) as { data?: Array<{ id?: string }> };
    catalog = (body.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === 'string');
  } catch {
    return;
  }
  if (catalog.length === 0) return;

  for (const model of getPrivateGatewayModels()) {
    if (catalog.includes(model)) continue;
    const suggestion = catalog.find((id) => id.toLowerCase() === model.toLowerCase());
    console.warn(
      `[PrivateGateway] Model "${model}" is not in ${baseURL}/models.` +
        (suggestion
          ? ` Did you mean "${suggestion}"? Model IDs are case-sensitive.`
          : ' Check PRIVATE_GATEWAY_MODELS.'),
    );
  }
}

interface PrivateGatewayOptions {
  id?: string;
  baseURL?: string;
  apiKey?: string;
  models?: string[];
}

export class PrivateGateway extends MastraModelGateway {
  readonly id: string;
  readonly name = 'Private Gateway';

  private readonly baseURL: string;
  private readonly apiKey?: string;
  private readonly models: string[];

  constructor(options: PrivateGatewayOptions = {}) {
    super();
    this.id = options.id ?? getPrivateGatewayId();
    this.baseURL = options.baseURL ?? process.env.PRIVATE_GATEWAY_BASE_URL ?? '';
    this.apiKey = options.apiKey ?? process.env.PRIVATE_GATEWAY_API_KEY;
    this.models = options.models ?? getPrivateGatewayModels();
  }

  async fetchProviders(): Promise<Record<string, ProviderConfig>> {
    return {
      [PROVIDER_ID]: {
        name: 'My Provider',
        models: this.models,
        apiKeyEnvVar: 'PRIVATE_GATEWAY_API_KEY',
        gateway: this.id,
        url: this.baseURL,
      },
    };
  }

  buildUrl(): string {
    return this.baseURL;
  }

  async getApiKey(): Promise<string> {
    if (!this.apiKey) {
      throw new Error('Missing PRIVATE_GATEWAY_API_KEY environment variable');
    }
    return this.apiKey;
  }

  resolveLanguageModel({
    modelId,
    providerId,
    apiKey,
    headers,
  }: {
    modelId: string;
    providerId: string;
    apiKey: string;
    headers?: Record<string, string>;
  }): GatewayLanguageModel {
    return createOpenAICompatible({
      name: providerId,
      apiKey,
      headers,
      baseURL: this.baseURL,
      supportsStructuredOutputs: true,
    }).chatModel(modelId);
  }
}

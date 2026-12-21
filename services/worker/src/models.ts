import Anthropic from "@anthropic-ai/sdk";
import { OpenAiClient } from "@czyzyk/shared";
import { llmProvider, type WorkerConfig } from "./config.js";
import { AnthropicDocumentChecker, OpenAiDocumentChecker, type DocumentChecker } from "./extraction/documents.js";
import { AnthropicExtractionModel, OpenAiExtractionModel, type ExtractionModel } from "./extraction/model.js";
import { AnthropicTriageModel, OpenAiTriageModel, type TriageModel } from "./extraction/triage.js";
import { AnthropicJudge, type JudgeClient } from "./eval/judge.js";

export interface WorkerModels {
  provider: "openai" | "anthropic";
  model: ExtractionModel;
  triage?: TriageModel;
  documents: DocumentChecker;
  /** Judge of evaluation runs (extraction-eval), when JUDGE_MODEL and the Anthropic key are set. */
  judge?: JudgeClient;
}

function judgeFor(config: WorkerConfig, client?: Anthropic): JudgeClient | undefined {
  if (!config.JUDGE_MODEL || !config.ANTHROPIC_API_KEY) return undefined;
  return new AnthropicJudge(client ?? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, maxRetries: 4 }), config.JUDGE_MODEL);
}

/**
 * Model clients for the worker (llm-provider): OpenAI when OPENAI_API_KEY and
 * OPENAI_EXTRACTION_MODEL are set, otherwise Anthropic. Model names only from configuration.
 */
export function buildModels(config: WorkerConfig): WorkerModels {
  if (llmProvider(config) === "openai") {
    const client = new OpenAiClient(config.OPENAI_API_KEY!, { maxRetries: 4 });
    const extraction = config.OPENAI_EXTRACTION_MODEL!;
    return {
      provider: "openai",
      model: new OpenAiExtractionModel(client, extraction),
      triage: config.OPENAI_TRIAGE_MODEL ? new OpenAiTriageModel(client, config.OPENAI_TRIAGE_MODEL) : undefined,
      documents: new OpenAiDocumentChecker(client, config.OPENAI_DOCUMENT_MODEL ?? extraction),
      ...optional({ judge: judgeFor(config) }),
    };
  }
  const anthropic = new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, maxRetries: 4 });
  const extraction = config.EXTRACTION_MODEL!;
  return {
    provider: "anthropic",
    model: new AnthropicExtractionModel(anthropic, extraction),
    triage: config.TRIAGE_MODEL ? new AnthropicTriageModel(anthropic, config.TRIAGE_MODEL) : undefined,
    documents: new AnthropicDocumentChecker(anthropic, config.DOCUMENT_MODEL ?? extraction),
    ...optional({ judge: judgeFor(config, anthropic) }),
  };
}

/** Leaves out undefined fields, so models without a judge keep their old shape. */
function optional<T extends Record<string, unknown>>(fields: T): Partial<T> {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<T>;
}

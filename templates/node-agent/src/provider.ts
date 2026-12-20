// Provider interface. Only adapter files import vendor SDKs.

export type Role = "user" | "assistant" | "tool";

export interface Msg {
  role: Role;
  content: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface ToolDef {
  name: string;
  description: string;
  parameters: object; // JSON Schema
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

export type StopReason = "end_turn" | "max_tokens" | "tool_use" | "stop_sequence";

export interface CompleteOptions {
  system?: string;
  messages: Msg[];
  tools?: ToolDef[];
  maxTokens: number;
  temperature?: number;
  jsonSchema?: object;
  signal?: AbortSignal;
}

export interface CompleteResult {
  text: string;
  toolCalls: ToolCall[];
  stopReason: StopReason;
  usage: Usage;
  model: string;
}

export interface LlmProvider {
  readonly name: string;
  complete(o: CompleteOptions): Promise<CompleteResult>;
  stream(o: CompleteOptions): AsyncIterable<string>;
  embed(texts: string[]): Promise<number[][]>;
}

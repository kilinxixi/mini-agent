import type { ChatCompletionTool } from "openai/resources/chat/completions";

export interface RegisteredTool {
  definition: ChatCompletionTool;
  execute(args: unknown): Promise<string>;
}

const tools = new Map<string, RegisteredTool>();

export function registerTool(tool: RegisteredTool): void {
  const name = tool.definition.function.name;
  if (tools.has(name)) {
    throw new Error(`工具已注册：${name}`);
  }
  tools.set(name, tool);
}

export function getTool(name: string): RegisteredTool | undefined {
  return tools.get(name);
}

export function getToolDefinitions(names: string[]): ChatCompletionTool[] {
  return names.map((name) => {
    const tool = tools.get(name);
    if (!tool) {
      throw new Error(`Preset 引用了未注册的工具：${name}`);
    }
    return tool.definition;
  });
}

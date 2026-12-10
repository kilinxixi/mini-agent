import "dotenv/config";
import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import { loadPresetTools } from "./preset";
import { getTool } from "./tools/registry";
import "./plugins/web-search";
import "./plugins/web-fetch";

const apiKey = process.env.DEEPSEEK_API_KEY;
if (!apiKey) {
  throw new Error("请先在 .env 中设置 DEEPSEEK_API_KEY。");
}

const client = new OpenAI({
  apiKey,
  baseURL: "https://api.deepseek.com",
});

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export type ToolCallEvent =
  | {
      phase: "start";
      name: string;
      arguments: string;
    }
  | {
      phase: "finish";
      name: string;
      success: boolean;
      result: string;
    };

export async function runAgent(
  userPrompt: string,
  onToolCall?: (event: ToolCallEvent) => void,
): Promise<string> {
  const prompt = userPrompt.trim();
  if (!prompt) {
    throw new Error("请输入需要处理的问题。");
  }

  const tools: ChatCompletionTool[] = await loadPresetTools();

  const messages: ChatCompletionMessageParam[] = [
    { role: "user", content: prompt },
  ];

  while (true) {
    const response = await client.chat.completions.create({
      model: "deepseek-chat",
      messages,
      tools,
      tool_choice: "auto",
    });

    const message = response.choices[0]?.message;
    if (!message) {
      throw new Error("DeepSeek 未返回有效消息。");
    }

    const toolCalls = message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      return message.content ?? "";
    }

    messages.push(message);
    for (const toolCall of toolCalls) {
      const name = toolCall.function.name;
      const rawArguments = toolCall.function.arguments;
      onToolCall?.({
        phase: "start",
        name,
        arguments: rawArguments,
      });

      let result: string;
      let success = true;
      const tool = getTool(name);
      if (!tool) {
        result = `Error: 未知工具 ${name}`;
        success = false;
      } else {
        try {
          const args: unknown = JSON.parse(rawArguments);
          result = await tool.execute(args);
        } catch (error) {
          result = `Error: ${errorMessage(error)}`;
          success = false;
        }
      }

      onToolCall?.({
        phase: "finish",
        name,
        success,
        result,
      });

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: result,
      });
    }
  }
}

async function main(): Promise<void> {
  const userPrompt = process.argv.slice(2).join(" ").trim();
  if (!userPrompt) {
    throw new Error('请提供任务，例如：npm start -- "搜索 TypeScript 最新版本"');
  }
  console.log(await runAgent(userPrompt));
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(errorMessage(error));
    process.exitCode = 1;
  });
}

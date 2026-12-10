import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { runAgent, type ToolCallEvent } from "./core";

const supportsColor = Boolean(stdout.isTTY && process.env.NO_COLOR === undefined);

function color(text: string, code: number): string {
  return supportsColor ? `\u001b[${code}m${text}\u001b[0m` : text;
}

const blue = (text: string): string => color(text, 34);
const white = (text: string): string => color(text, 97);
const muted = (text: string): string => color(text, 90);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function showHelp(): void {
  console.log(
    `\n${blue("使用帮助")}\n` +
      `  输入问题开始对话，工具调用过程会实时显示。\n` +
      `  ${blue("/help")}  查看帮助和搜索示例\n` +
      `  ${blue("/exit")}  退出程序\n\n` +
      `${muted("搜索示例")}  ${white("搜索今天的AI行业新闻")}\n`,
  );
}

function displayToolCall(event: ToolCallEvent): void {
  if (event.phase === "start") {
    let args = event.arguments;
    try {
      args = JSON.stringify(JSON.parse(event.arguments), null, 2);
    } catch {
      // Keep the original arguments visible when the model returns invalid JSON.
    }

    console.log(
      `\n${blue("◆ 工具调用")} ${white(event.name)}\n` +
        `${muted("参数")}\n${white(args)}\n` +
        `${blue("状态")} ${muted("执行中…")}`,
    );
    return;
  }

  const status = event.success ? blue("✓ 完成") : color("✗ 失败", 31);
  console.log(
    `${status} ${white(event.name)}\n` +
      `${muted("返回结果")}\n${white(event.result)}`,
  );
}

function showHeader(): void {
  console.log(
    `${blue("────────────────────────────────────────────")}\n` +
      `${white("  MINI AGENT")} ${blue("·")} ${blue("Web Search / Fetch")}\n` +
      `${muted("  输入 /help 查看帮助")}\n` +
      `${blue("────────────────────────────────────────────")}`,
  );
}

async function main(): Promise<void> {
  const terminal = createInterface({ input: stdin, output: stdout });
  showHeader();

  try {
    stdout.write(`\n${blue("你")} ${white(">")} `);
    for await (const line of terminal) {
      const prompt = line.trim();
      if (prompt === "/exit") {
        console.log(`\n${muted("已退出。")}`);
        break;
      }
      if (prompt === "/help") {
        showHelp();
        stdout.write(`${blue("你")} ${white(">")} `);
        continue;
      }
      if (!prompt) {
        stdout.write(`${blue("你")} ${white(">")} `);
        continue;
      }

      try {
        const answer = await runAgent(prompt, displayToolCall);
        console.log(`\n${blue("Agent")} ${white(">")} ${white(answer)}`);
      } catch (error) {
        console.error(`\n${color("错误", 31)} ${errorMessage(error)}`);
      }
      stdout.write(`\n${blue("你")} ${white(">")} `);
    }
  } finally {
    terminal.close();
  }
}

main().catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exitCode = 1;
});

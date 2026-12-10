import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { getToolDefinitions } from "./tools/registry";

interface Preset {
  tools: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function loadPresetTools(): Promise<ChatCompletionTool[]> {
  const presetPath = path.resolve(__dirname, "../presets/default.yaml");
  const source = await readFile(presetPath, "utf8");

  let value: unknown;
  try {
    value = parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Preset YAML 解析失败：${detail}`);
  }

  if (
    !isRecord(value) ||
    !Array.isArray(value.tools) ||
    !value.tools.every((tool): tool is string => typeof tool === "string")
  ) {
    throw new Error("Preset 格式无效：tools 必须是工具名称数组。");
  }

  const preset: Preset = { tools: value.tools };
  if (preset.tools.length === 0 || new Set(preset.tools).size !== preset.tools.length) {
    throw new Error("Preset 至少需要一个工具，且工具名称不能重复。");
  }

  return getToolDefinitions(preset.tools);
}

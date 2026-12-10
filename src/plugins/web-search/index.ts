import { registerTool } from "../../tools/registry";

const MAX_RESULTS = 5;
const MAX_QUERY_LENGTH = 400;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

registerTool({
  definition: {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the web and return concise source results.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The web search query.",
          },
          max_results: {
            type: "integer",
            description: "Number of results to return, from 1 to 5.",
            minimum: 1,
            maximum: MAX_RESULTS,
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  },
  execute: async (args: unknown): Promise<string> => {
    if (!isRecord(args) || typeof args.query !== "string") {
      throw new Error("工具参数必须包含字符串类型的 query。");
    }

    const query = args.query.trim();
    if (query.length === 0 || query.length > MAX_QUERY_LENGTH) {
      throw new Error(`query 长度必须为 1 到 ${MAX_QUERY_LENGTH} 个字符。`);
    }

    const maxResults = args.max_results ?? MAX_RESULTS;
    if (
      typeof maxResults !== "number" ||
      !Number.isInteger(maxResults) ||
      maxResults < 1 ||
      maxResults > MAX_RESULTS
    ) {
      throw new Error(`max_results 必须是 1 到 ${MAX_RESULTS} 之间的整数。`);
    }

    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) {
      throw new Error("请先在 .env 中设置 TAVILY_API_KEY。");
    }

    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: "basic",
        max_results: maxResults,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new Error(`Tavily 搜索失败（HTTP ${response.status}）。`);
    }

    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.results)) {
      throw new Error("Tavily 返回了无法识别的搜索结果格式。");
    }

    const results = payload.results.map((entry, index) => {
      if (
        !isRecord(entry) ||
        typeof entry.title !== "string" ||
        typeof entry.url !== "string" ||
        typeof entry.content !== "string"
      ) {
        throw new Error(`Tavily 返回的第 ${index + 1} 条结果格式无效。`);
      }

      let url: URL;
      try {
        url = new URL(entry.url);
      } catch {
        throw new Error(`Tavily 返回的第 ${index + 1} 条结果 URL 无效。`);
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error(`Tavily 返回的第 ${index + 1} 条结果不是 HTTP(S) URL。`);
      }

      return {
        title: entry.title.slice(0, 300),
        url: url.toString(),
        snippet: entry.content.slice(0, 1200),
        ...(typeof entry.score === "number" ? { score: entry.score } : {}),
      };
    });

    return JSON.stringify(results);
  },
});

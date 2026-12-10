import { registerTool } from "../../tools/registry";

const MAX_URL_LENGTH = 8192;
const MAX_CONTENT_LENGTH = 20_000;
const FETCH_ENDPOINT = "https://api.deepseek.com/v1/tools/fetch";
const REQUEST_TIMEOUT_MS = 30_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validateUrl(input: unknown): string {
  if (typeof input !== "string" || input.length === 0) {
    throw new Error("工具参数必须包含字符串类型的 url。");
  }
  if (input.length > MAX_URL_LENGTH) {
    throw new Error(`网页地址不能超过 ${MAX_URL_LENGTH} 个字符。`);
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("无效的网页 URL。");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("仅允许 HTTP 或 HTTPS 网页地址。");
  }
  if (!url.hostname || url.username || url.password) {
    throw new Error("网页 URL 必须包含主机名，且不能包含用户名或密码。");
  }

  return url.toString();
}

async function fetchWebpage(input: unknown): Promise<string> {
  const url = validateUrl(input);
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("请先在 .env 中设置 DEEPSEEK_API_KEY。");
  }

  const response = await fetch(FETCH_ENDPOINT, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek 网页抓取失败（HTTP ${response.status}）。`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("DeepSeek Fetch API 返回了无效的 JSON。");
  }

  if (
    !isRecord(payload) ||
    typeof payload.title !== "string" ||
    typeof payload.content !== "string"
  ) {
    throw new Error("DeepSeek Fetch API 返回了无法识别的响应格式。");
  }

  const title = payload.title.trim();
  const content = payload.content.trim();
  if (!content) {
    throw new Error("DeepSeek Fetch API 未能提取网页正文。");
  }

  const page = [title && `# ${title}`, content].filter(Boolean).join("\n\n");
  if (page.length <= MAX_CONTENT_LENGTH) {
    return page;
  }

  return `${page.slice(0, MAX_CONTENT_LENGTH)}\n\n[网页内容已截断]`;
}

registerTool({
  definition: {
    type: "function",
    function: {
      name: "fetch_webpage",
      description:
        "Fetch a web page using DeepSeek Fetch API and return its title and Markdown content.",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "An HTTP or HTTPS page URL without username or password.",
            maxLength: MAX_URL_LENGTH,
          },
        },
        required: ["url"],
        additionalProperties: false,
      },
    },
  },
  execute: async (args: unknown): Promise<string> => {
    if (!isRecord(args)) {
      throw new Error("工具参数必须为对象。");
    }
    return fetchWebpage(args.url);
  },
});

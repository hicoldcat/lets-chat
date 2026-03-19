type ChatRequestPayload = {
  stream?: boolean;
};

const FENCE = "```";

const LONG_MARKDOWN = String.raw`# Let's Chat Mock Mode

> 你当前未配置 API Key，系统已自动切换到 **虚拟测试 API**。

## 1) 这是什么

这是一个用于界面演示和联调的长文本响应，包含：

- Markdown 标题、列表、表格
- 引用块
- TypeScript 代码片段
- JSON 代码片段
- 长段落内容

## 2) 使用建议

1. 测试打字机效果是否平滑
2. 测试滚动是否自动跟随
3. 测试代码高亮样式和表格样式
4. 测试移动端抽屉与输入区交互

## 3) 示例代码（TypeScript）

${FENCE}ts
type Message = { role: "user" | "assistant"; content: string };

function summarize(messages: Message[]) {
  const total = messages.length;
  const last = messages[total - 1]?.content ?? "";
  return {
    total,
    preview: last.slice(0, 120),
    timestamp: new Date().toISOString(),
  };
}
${FENCE}

## 4) 数学公式示例

行内公式：$E = mc^2$，$a^2 + b^2 = c^2$。

块级公式：

$$
\int_{0}^{1} x^2\,dx = \frac{1}{3}
$$

以及：

$$
\nabla \cdot \vec{E} = \frac{\rho}{\varepsilon_0}
$$

矩阵示例：

$$
A = \begin{bmatrix}
1 & 2 & 3 \\
0 & 1 & 4 \\
5 & 6 & 0
\end{bmatrix}
$$

## 5) 示例配置（JSON）

${FENCE}json
{
  "mode": "mock",
  "stream": true,
  "highlight": "enabled",
  "features": [
    "drawer",
    "settings-modal",
    "markdown",
    "attachments",
    "math",
    "mermaid"
  ]
}
${FENCE}

## 6) Mermaid 图表示例

流程图：

${FENCE}mermaid
flowchart LR
  A[用户发送消息] --> B{是否开启 Mock Mode}
  B -- 是 --> C[调用 /api/mock-chat]
  B -- 否 --> D[调用 /api/chat]
  C --> E[流式返回演示文本]
  D --> F[请求真实模型]
  E --> G[Streamdown 渲染]
  F --> G[Streamdown 渲染]
${FENCE}

时序图：

${FENCE}mermaid
sequenceDiagram
  participant U as User
  participant W as Web UI
  participant A as API Route
  participant M as Model/Mock
  U->>W: 提交消息
  W->>A: POST /api/chat or /api/mock-chat
  A->>M: 转发请求
  M-->>A: 流式 chunks
  A-->>W: stream response
  W-->>U: 打字机显示结果
${FENCE}

状态图：

${FENCE}mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Sending: 点击发送
  Sending --> Streaming: 接收到首个 chunk
  Streaming --> Completed: 返回 [DONE]
  Streaming --> Error: 请求异常
  Error --> Idle: 重试
  Completed --> Idle: 等待下一次输入
${FENCE}

类图：

${FENCE}mermaid
classDiagram
  class ChatSettings {
    +string apiKey
    +string model
    +string baseUrl
    +bool mockMode
  }
  class Conversation {
    +string id
    +string title
    +Message[] messages
  }
  class Message {
    +string id
    +string role
    +string content
  }
  Conversation "1" --> "many" Message
${FENCE}

饼图：

${FENCE}mermaid
pie title 会话内容构成占比
  "普通文本" : 48
  "代码块" : 22
  "表格" : 12
  "数学公式" : 10
  "Mermaid 图" : 8
${FENCE}

甘特图：

${FENCE}mermaid
gantt
  title Lets Chat 功能迭代计划
  dateFormat  YYYY-MM-DD
  section Core
  流式对话         :done,    task1, 2026-03-01, 3d
  多会话管理       :done,    task2, 2026-03-04, 3d
  section Rendering
  Streamdown 接入  :done,    task3, 2026-03-07, 2d
  Mermaid 图支持   :active,  task4, 2026-03-09, 3d
  section Experience
  滚动与复制优化   :         task5, 2026-03-12, 2d
${FENCE}

## 7) 功能验收清单

| 功能 | 当前状态 | 说明 |
| --- | --- | --- |
| 流式输出 | ✅ | 每次响应分片输出 |
| Markdown 渲染 | ✅ | 支持列表、引用、表格、代码块 |
| 代码高亮 | ✅ | 使用 @streamdown/code |
| 移动端抽屉 | ✅ | 左侧会话在移动端侧滑打开 |
| 设置弹窗 | ✅ | 支持测试连接 |
| Mermaid 渲染 | ✅ | 支持流程图/时序图/状态图/类图/饼图/甘特图 |
| CJK 处理 | ✅ | 改善中日韩文本断句 |

## 8) 表格与任务列表示例

| 模块 | 目标 | 状态 | 负责人 |
| --- | --- | --- | --- |
| 渲染器 | 支持流式 Markdown | ✅ 完成 | Frontend |
| 对话流 | 打字机输出稳定 | ✅ 完成 | Frontend |
| Mock API | 低速长文本回放 | ✅ 完成 | Backend |
| 设置弹窗 | 测试连接能力 | ✅ 完成 | Fullstack |

- [x] 支持普通段落
- [x] 支持代码块高亮
- [x] 支持表格
- [x] 支持数学公式
- [x] 支持 Mermaid 图

## 9) 长文段落

在真实产品中，用户并不总是立刻配置 API Key。为了让首次访问体验更完整，Mock Mode 可以保证页面在“无密钥”状态也具备可交互性，避免“点了没反应”或“只能看到报错”的冷启动体验。

通过这段虚拟输出，你可以快速验证排版、字体节奏、气泡宽度、代码块溢出处理、段落间距、以及长文本时的滚动表现。

此外，这种模式也适合给产品同学、设计同学、测试同学做演示，不依赖真实模型配额，不受网络波动影响。

---

如果你已经准备好连接真实模型，请打开左侧设置图标，填写 API Key 后重试。`;

function chunkText(input: string, chunkSize = 14) {
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += chunkSize) {
    chunks.push(input.slice(i, i + chunkSize));
  }
  return chunks;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createMockStream() {
  const encoder = new TextEncoder();
  const chunks = chunkText(LONG_MARKDOWN);

  const toSseEvent = (text: string) => {
    // SSE requires each data line to be prefixed with "data:".
    const lines = text.split("\n");
    return `${lines.map((line) => `data: ${line}`).join("\n")}\n\n`;
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(toSseEvent(chunk)));
        await wait(Math.floor(Math.random() * 201) + 50);
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as ChatRequestPayload;
    if (payload.stream) {
      return new Response(createMockStream(), {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    return Response.json({ content: LONG_MARKDOWN });
  } catch {
    return Response.json({ error: "mock api 请求失败" }, { status: 500 });
  }
}

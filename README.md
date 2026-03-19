# 🎭 Let's Chat

> 🎯 一个现代化、可开源的多供应商 AI 聊天 Web 应用（Next.js + Tailwind CSS）。

🌐 Language: **简体中文** | [English](./README.en.md)

<p align="left">
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/TailwindCSS-v4-38BDF8?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Streamdown-Markdown-7C3AED" alt="Streamdown" />
  <img src="https://img.shields.io/badge/Open%20Source-Yes-10B981" alt="Open Source" />
  <img src="https://img.shields.io/badge/PRs-Welcome-F59E0B" alt="PRs Welcome" />
</p>

<p align="left">
  <img src="https://img.shields.io/github/stars/hicoldcat/lets-chat?style=social" alt="GitHub stars" />
  <img src="https://img.shields.io/github/forks/hicoldcat/lets-chat?style=social" alt="GitHub forks" />
  <img src="https://img.shields.io/github/issues/hicoldcat/lets-chat" alt="GitHub issues" />
  <img src="https://img.shields.io/github/issues-pr/hicoldcat/lets-chat" alt="GitHub PRs" />
  <img src="https://img.shields.io/github/last-commit/hicoldcat/lets-chat" alt="Last commit" />
  <img src="https://img.shields.io/github/license/hicoldcat/lets-chat" alt="License" />
  <img src="https://img.shields.io/github/repo-size/hicoldcat/lets-chat" alt="Repo size" />
</p>

## ✨ 功能特性

- 💬 类 ChatGPT 的对话体验
- 🌊 流式输出 + Markdown 渲染
- 🧠 思考模式（可折叠思考块）
- 🧩 多模型供应商配置 + Custom 兜底
- 📦 按供应商缓存模型列表（互不污染）
- 📎 附件上传（文本提取后注入上下文）
- 🧪 Mock Mode（无 Key 也可演示）
- 📱 移动端抽屉式会话列表

## 🖼️ 项目截图

### 主界面

![主界面截图](./screenshots/main.png)

### 设置弹窗

![设置弹窗截图](./screenshots/settings.png)

### 移动端抽屉

![移动端截图](./screenshots/mobile-drawer.png)

## 🧱 技术栈

- **框架：** Next.js 16（App Router）
- **UI：** React 19、Tailwind CSS v4
- **语言：** TypeScript（strict）
- **Markdown 渲染：** streamdown

## 📂 项目结构

```text
src/
├─ app/
│  ├─ api/
│  │  ├─ chat/route.ts         # 多供应商聊天代理
│  │  ├─ models/route.ts       # 多供应商模型列表查询
│  │  ├─ mock-chat/route.ts    # SSE mock 流
│  │  └─ user-info/route.ts    # 用户信息探测（可选）
│  ├─ globals.css              # 全局样式 + streamdown 样式
│  ├─ layout.tsx               # 根布局与 metadata
│  └─ page.tsx                 # 主聊天页面（状态与流解析）
├─ components/chat/
│  ├─ icons.tsx                # Logo 与图标
│  └─ message-markdown.tsx     # Markdown 渲染包装组件
├─ lib/
│  ├─ chat-helpers.ts          # 聊天辅助函数
│  └─ providers.ts             # 供应商配置与请求头策略
└─ types/
   └─ chat.ts                  # 共享类型与默认配置

screenshots/
└─ (在此放置项目截图)
```

## ⚡ 快速开始

```bash
npm install
npm run dev
```

打开：`http://localhost:3000`

## 🛠️ 常用命令

```bash
npm run dev    # 启动开发服务
npm run lint   # ESLint 检查
npm run build  # 生产构建
npm run start  # 启动生产服务
```

## 🧭 使用方式

1. 点击左侧设置（⚙️）
2. 选择模型供应商（或 `Custom`）
3. 填写 `API Key` 与 `Base URL`
4. 点击刷新模型（🔄）并选择模型
5. 开始对话

## 🔌 供应商适配说明

- 前端统一配置，后端按供应商自动适配：
  - `chatPath`
  - `modelsPath`
  - `extraHeaders`
  - 思考参数映射（如 `reasoning_effort` / `enable_thinking`）
- 不在列表中的供应商可用 `Custom (OpenAI Compatible)`。

## 🔐 安全说明

- API Key 默认保存在浏览器本地（localStorage），请仅在可信设备使用。
- 不要提交密钥、token、私有凭证到仓库。

## 🤝 参与贡献

欢迎提交 Issue / PR：

1. Fork 仓库
2. 新建分支
3. 执行 `npm run lint && npm run build`
4. 提交 PR（建议附上 UI 截图）

## 📈 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=hicoldcat/lets-chat&type=Date)](https://www.star-history.com/#hicoldcat/lets-chat&Date)

## 👀 Visitors

<p align="left">
  <img src="https://visitor-badge.laobi.icu/badge?page_id=hicoldcat.lets-chat" alt="visitor badge" />
</p>

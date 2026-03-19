# 🎭 Let's Chat

> 🎯 A modern, open-source, multi-provider AI chat web app built with Next.js + Tailwind CSS.

🌐 Language: [简体中文](./README.md) | **English**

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

## ✨ Features

- 💬 ChatGPT-like conversation UX
- 🌊 Streaming response + markdown rendering
- 🧠 Optional thinking mode with collapsible think block
- 🧩 Multi-provider model config + custom fallback
- 📦 Provider-scoped model cache (no cross-provider contamination)
- 📎 Attachment upload with text extraction into context
- 🧪 Mock Mode for demos without real API keys
- 📱 Mobile drawer conversation list

## 🖼️ Screenshots

### Main UI

![Main UI](./screenshots/main.png)

### Settings Modal

![Settings Modal](./screenshots/settings.png)

### Mobile Drawer

![Mobile Drawer](./screenshots/mobile-drawer.png)

## 🧱 Tech Stack

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19, Tailwind CSS v4
- **Language:** TypeScript (strict)
- **Markdown Renderer:** streamdown

## 📂 Project Structure

```text
src/
├─ app/
│  ├─ api/
│  │  ├─ chat/route.ts         # provider-adapted chat proxy
│  │  ├─ models/route.ts       # provider-adapted model list
│  │  ├─ mock-chat/route.ts    # SSE mock stream
│  │  └─ user-info/route.ts    # optional user-info probe
│  ├─ globals.css              # global styles + streamdown styles
│  ├─ layout.tsx               # root layout + metadata
│  └─ page.tsx                 # main chat UI + stream parser
├─ components/chat/
│  ├─ icons.tsx                # logo/icons
│  └─ message-markdown.tsx     # markdown renderer wrapper
├─ lib/
│  ├─ chat-helpers.ts          # helper utilities
│  └─ providers.ts             # provider configs + header strategy
└─ types/
   └─ chat.ts                  # shared domain types + defaults

screenshots/
└─ (put project screenshots here)
```

## ⚡ Quick Start

```bash
npm install
npm run dev
```

Open: `http://localhost:3000`

## 🛠️ Scripts

```bash
npm run dev    # start dev server
npm run lint   # run eslint
npm run build  # production build
npm run start  # start production server
```

## 🧭 Usage

1. Open settings (⚙️)
2. Select provider (or `Custom`)
3. Fill `API Key` and `Base URL`
4. Refresh models (🔄) and choose one
5. Start chatting

## 🔌 Provider Compatibility

Backend adapts requests by provider:

- chat endpoint path
- model list endpoint path
- provider-specific extra headers
- thinking parameter mapping

If your provider is not listed, use **Custom (OpenAI Compatible)**.

## 🔐 Security Notes

- API keys are stored in localStorage for convenience.
- Use trusted devices only.
- Never commit secrets/tokens.

## 🤝 Contributing

Contributions are welcome:

1. Fork the repo
2. Create a branch
3. Run `npm run lint && npm run build`
4. Open a PR (screenshots recommended for UI changes)

## 📈 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=hicoldcat/lets-chat&type=Date)](https://www.star-history.com/#hicoldcat/lets-chat&Date)

## 👀 Visitors

<p align="left">
  <img src="https://visitor-badge.laobi.icu/badge?page_id=hicoldcat.lets-chat" alt="visitor badge" />
</p>

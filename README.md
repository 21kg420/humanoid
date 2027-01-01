# Humanoid

An infinite canvas for AI conversations with Claude, ChatGPT, Gemini, local Ollama models and other OpenAI-compatible services. Every conversation is a bubble: conversations branch off, merge, and show up as a tree in the mind map on the left.

The app is available in **English** and **Turkish** (Settings → Appearance → Language).

## Why I built Humanoid

Have you ever felt lost in a long conversation with an AI? I have. One chat starts with a question about vibration theory, drifts into a job application, comes back to the first question, and after an hour I can't find anything in it anymore.

I struggle to follow topics in a single endless scroll, so I built Humanoid: every topic gets its own bubble on a canvas, branches show where a conversation split, and the mind map shows the whole picture at a glance. The AI can see the other branches, so nothing you said is lost.

I think it can help you too, so I made it free and open source. It's built with the help of Claude. If you like it, a star on GitHub helps a lot.

## Installation (Windows)

1. Download `Humanoid-Setup-x.y.z.exe` from the [Releases](../../releases/latest) page.
2. Double-click it. If Windows shows "Windows protected your PC", click "More info", then "Run anyway".
3. The installer doesn't ask for administrator permission; Humanoid is added to your desktop and Start menu.

After the first install, new versions come from inside the app: an "Update" bar appears at the top, or go to Settings → Updates.

## Connecting an AI

Humanoid works with several AIs. Pick one in Settings → AI connection and paste your own API key:

| Provider | Where to get a key |
| --- | --- |
| Claude (Anthropic) | [platform.claude.com](https://platform.claude.com) |
| ChatGPT (OpenAI) | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |
| Gemini (Google) | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| Ollama (on your computer) | No key: install [Ollama](https://ollama.com/download) and download a model |
| Other (OpenAI-compatible) | The service's own site, e.g. OpenRouter, DeepSeek, Grok, Mistral |

A ChatGPT or Claude subscription doesn't include API access; API use is billed separately by each provider. Without a key the app runs in demo mode: replies are fake and free, so you can try everything first.

## Features

- Infinite canvas with draggable conversation bubbles and several chat windows open at once
- Branch from any message, or ask the AI to create branches for you; a new branch sees every message of its parent conversations
- Branches notice each other, and conversations can be merged
- A NotebookLM-style mind map in a floating, resizable box that expands, collapses and can be rearranged by dragging
- Import your claude.ai or ChatGPT conversations as bubbles, and split long conversations into branches by topic automatically
- Edit messages, stop replies, and let the AI create, merge and move branches, write into other branches, recolor and rename conversations
- A guided tour on first launch and a "What's new" bell after every update
- Attach PDF, image, Word, PowerPoint, Excel and text files
- Voice messages: speak and your words are typed into the message box (OpenAI, Gemini or free on-computer Whisper)
- Export to Markdown, windows pinned to the canvas, semantic zoom, branch suggestions
- Auto arrange for the canvas and the mind map, and short AI-written names and summaries
- Spending view for Claude: credit left, cost of every reply and an estimate before you send
- Light and dark mode, and a "thought pool" background

## Privacy

Conversations and files are stored only on your computer, in the `Documents\Humanoid` folder. API keys (including an optional Admin key) are stored with Windows encryption and never leave your computer except to talk to the provider. Voice messages transcribed on your computer never leave it. The app only connects to the AI provider you chose (when you send a message or use online transcription), to Hugging Face once to download the on-computer speech model, and to GitHub to check for updates.

## Version history

See [CHANGELOG.md](CHANGELOG.md) for what changed in every version, from the first working build to today, with screenshots of each stage.

## Building from source

Requires Node.js 22 on Windows and [NSIS](https://nsis.sourceforge.io).

```
npm ci
npx vite build
npx electron-builder --win --x64 --dir
makensis build/installer.nsi
```

The installer ends up in `release/`. When the version in `package.json` (and `build/installer.nsi`) is raised and pushed to `main`, GitHub Actions builds the installer and publishes it as a release automatically.

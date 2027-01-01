# Changelog

Everything that changed in Humanoid, newest first.

Versions before 0.7.0 were built and tested privately before this repository existed, so only their descriptions are listed here; their installers are not published. The screenshots under each version were taken while that version was being tested. From 0.7.0 on, every version has its own installer on the [Releases](../../releases) page.

## v0.16.0

- **Bubbles fit their names.** Each bubble is sized so that its whole name fits on a few lines without cutting words in half.
- **Resize a bubble yourself.** Select a bubble and drag the handle on its edge to make it bigger or smaller; its centre stays in place. Double-click the handle to go back to the automatic size.
- **Size for all bubbles.** Settings → Appearance → Bubble size scales every bubble at once. Auto arrange takes the sizes into account.
- **Import from ChatGPT.** The import window now also reads ChatGPT's data export (Settings → Data controls → Export data on ChatGPT). As with claude.ai, the last used version of each conversation is taken, and images are marked as [image].

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.16-bubble-fit.png" alt="Bubbles that fit their names" title="Bubbles that fit their names" width="420">

## v0.15.0

- **Spending.** A wallet at the top shows the credit you have left (or this month's spend until you enter your credit). Click it for today, this month, the average per message and the conversations that cost the most.
- **Cost on every reply.** Under each reply: what it cost, tokens in and out, how much came from the cache (90% cheaper), and the model. Helper requests such as searching other branches are included.
- **Estimate before sending.** Under the message box: roughly what the next message will cost, based on the context it will carry.
- **Credit and exact numbers.** Claude's API doesn't report your remaining credit, so you enter your Console balance once ("I loaded it today") and the app subtracts as you spend. Optionally add an Admin key (sk-ant-admin…) to read the exact amounts from Anthropic's cost report instead of the app's own calculation. Both stay only on your computer; the Admin key is stored encrypted.
- **The AI can delete conversations, with your OK.** Asking for a branch to be deleted shows a confirmation box with Delete and Keep; nothing is removed until you press Delete. Branches under it move up to its parent unless you asked to delete them too.
- Costs are shown for Claude for now; other providers show token counts.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.15-cost.png" alt="Cost under a reply, estimate and delete confirmation" title="Cost under a reply, estimate and delete confirmation" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.15-spending.png" alt="Spending panel" title="Spending panel" width="420">

## v0.14.1

- **Merged conversations sit in front of their sources.** In the mind map a merged conversation is now placed one column to the right of the conversations it merges, at their middle height, instead of among its siblings; lines to it are short and no longer run through the whole list. Its own branches follow it.
- **Canvas auto arrange is layered.** A conversation's ring is one further out than everything it comes from (its parent and its merge sources). Sources of the same merge are grouped next to each other on their ring and the merged conversation sits just outside them, between them, so merge lines don't cross the centre or pile on top of each other.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.14.1-canvas.png" alt="Layered canvas arrange" title="Layered canvas arrange" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.14.1-map.png" alt="Merges in front of their sources in the mind map" title="Merges in front of their sources in the mind map" width="420">

## v0.14.0

- **Auto arrange the canvas.** The new "Auto arrange" button at the bottom right places every bubble by its branch structure: each tree around its root, sub-branches further out in their parent's direction, merged conversations next to their source. It animates, fits the view, and "Undo" puts everything back.
- **Auto arrange the mind map.** "Auto arrange" in the mind map (it replaces "Reset layout") puts moved boxes back and reorders branches so that merged conversations sit next to the ones they come from, which cuts down crossing lines. The ⋈ button hides or shows merge lines.
- **Short names and summaries.** When a conversation's name comes from its first message, it is replaced by a short 2–4 word name after the first reply. Every conversation gets a short "Summary" at the top of its window, refreshed as it grows. Imported conversations get them too. For existing ones, use "Shorten long names and add summaries" in the project menu, or "Short name and summary" in a conversation's ⋯ menu.
- **Merging from a list.** ⋯ → "Merge with another conversation" now opens a searchable list instead of asking you to click a bubble, and merged conversations can be picked like any other.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.14-auto-arrange.png" alt="Auto arranged canvas with a summary" title="Auto arranged canvas with a summary" width="420">

## v0.13.0

- **The AI can merge conversations.** Ask for example "open a Minor improvements branch and merge the related conversations into it". The target conversation then knows the full text of every source, and dashed merge links appear on the canvas and in the mind map. The sources stay where they are. This works into an existing conversation too.
- **The AI can move branches.** "Move the Hel branch under Major features" moves it (with its own branches) under the new parent, or "make it top-level" detaches it. Moves that would put a branch under its own sub-branch are skipped.
- Both show up in the reply's "Done" line.

## v0.12.0

- **Split into branches by topic.** In a long conversation's ⋯ menu choose "Split into branches by topic". The AI reads the conversation and finds where the topic changes; you see a preview with a name and message range for each part, can rename or untick parts, and confirm. Each part becomes a branch with a copy of its messages. The original conversation stays as it is, and the new branches start with the long original turned off in "What does this conversation know?" so they stay light.
- **Automatic split on import.** When importing from Claude, "Split long conversations into branches automatically" (on by default) does this for every conversation with 8 or more messages.
- **Branches notice other projects too.** Related parts are now also searched in your other projects, shown with the project's name. Turn it off in Settings → "Look in other projects too".
- Better search for related parts: long messages are searched around the matching words instead of only their beginning.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.12-split.png" alt="An imported conversation split into branches" title="An imported conversation split into branches" width="420">

## v0.11.1

- Fixed: when two branches have the same name (for example "Uyum ve Lirikalite" under two different poems), the AI wrote into the first one it found. It now picks the one closest to the conversation you are in, preferring that conversation's own branches, and the AI can also name the exact one as "Parent > Branch".
- The "Done" line now shows which branch was written into, with its parent's name when names repeat.

## v0.11.0

- **The AI can write into other branches.** Ask for example "put the sound analysis in the Rhythm branch and the image analysis in the Imagery branch": the analyses land in those branches instead of piling up in one reply. Or say "ask this in the Imagery branch and answer there": the message is sent in that branch and answered with that branch's own context.
- **Guided tour.** On first launch a short tour shows what is where: canvas, mind map, chat window, branching, voice, files, projects and settings. Skip it any time.
- **What's new.** A bell icon at the top right shows what changed in each version, with a red dot after an update. "Show me" next to an item highlights that feature on screen. After an update the box opens once by itself; close it with × or Esc.
- Hovering the number on a bubble now explains it: it is the number of messages in that conversation.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.11-tour.png" alt="Guided tour" title="Guided tour" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.11-whats-new.png" alt="What's new" title="What's new" width="420">

## v0.10.0

- **Import from Claude.** Bring your claude.ai conversations into Humanoid: export your data on claude.ai, then choose the file in the project menu → "Import from Claude" (or Settings → Storage). Search, pick the conversations you want, and each one becomes a bubble with all its messages, in this project or a new one.
- **The AI can change colors and rename.** Ask for example "make this branch and everything under it purple" or "rename Hades to …". A "Done" line in the reply shows what changed.
- **Pick any color yourself**: the rainbow swatch in a conversation's ⋯ menu opens a full color picker.
- **Edit messages.** Hover a message and press Edit. Editing your own message removes what came after it and writes the reply again; editing a reply just corrects its text.
- **Stop a reply** with the new "Stop the reply" button right under the text as it is being written (the Stop button next to the message box still works too).
- **The mind map is now a floating box** on the canvas: drag it by its header and resize it from any edge or corner. Hide it with ‹ and bring it back with the button at the top left.
- Bigger corner handles make resizing windows easier.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.10-colors-floating-map.png" alt="AI color change and floating mind map" title="AI color change and floating mind map" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.10-import.png" alt="Import from Claude" title="Import from Claude" width="420">

## v0.9.1

- **The AI can create branches.** Ask it in any conversation, for example "open a branch for this, with two sub-branches", and the bubbles appear on the canvas and in the mind map, each with its starting notes. A "Branches created" line in the reply links to them.
- New branches, whether you open them or the AI does, are placed in free space instead of on top of other bubbles.
- Chat windows can be resized from every edge and corner, not just the bottom-right corner.
- The installer is now English only, and names with special characters display correctly.
- Saving a server address for Ollama or another service now picks a model automatically.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.9.1-ai-branches.png" alt="Branches created by the AI" title="Branches created by the AI" width="420">

## v0.9.0

- **Voice messages.** Press the microphone button in a chat window, speak, and press it again: your words appear in the message box, so you can fix them before sending.
- Transcription is picked automatically: OpenAI if you have an OpenAI key, otherwise Gemini, otherwise Whisper running on your own computer (free and private; the model is downloaded once on first use, then works offline). Claude doesn't accept audio, so it isn't used for this.
- New "Voice messages" section in Settings: choose who transcribes, the spoken language (Turkish, English, Dutch, German, French, Spanish, Italian) and, for on-computer Whisper, faster or more accurate.
- While recording you see a timer and a level meter; recordings stop by themselves after 5 minutes.
- The app only asks Windows for the microphone, never the camera.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.9-voice.png" alt="Recording a voice message" title="Recording a voice message" width="420">

## v0.8.0

- Works with more AIs, not just Claude. Pick one in Settings → AI connection:
  - **Claude** (Anthropic)
  - **ChatGPT** (OpenAI)
  - **Gemini** (Google)
  - **Ollama**: models running on your own computer, free and offline
  - **Other**: any OpenAI-compatible service, such as OpenRouter, DeepSeek, Grok or Mistral
- Each provider keeps its own API key (stored with Windows encryption) and model, so you can switch back and forth.
- "Load models" fetches the models your account can use.
- New "Model for small tasks" setting: branch awareness and branch suggestions use it, so a cheap model keeps costs down.
- Attachments work with every provider. Images are sent as images; PDFs go to ChatGPT as files and to the others as extracted text.
- Hidden "thinking" text that some models send is left out of the reply.
- Usage in Settings now shows messages and tokens for every provider, plus an estimated dollar amount for Claude.

## v0.7.0

- The app is now in **English and Turkish**. English is the default; switch in Settings → Appearance → Language.
- Error messages, demo-mode replies, Markdown exports and the example project follow the chosen language.
- Claude still replies in whatever language you write in.
- The installer follows the Windows language (English or Turkish); from 0.9.1 it is English only.
- The installer is now called `Humanoid-Setup-x.y.z.exe`, and the uninstaller `Uninstall.exe`.
- Better branch suggestions in demo mode (common English words are ignored).
- English README, and installers are now built and published automatically by GitHub.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.7-english.png" alt="English interface" title="English interface" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.7-turkish.png" alt="Switched to Turkish in Settings" title="Switched to Turkish in Settings" width="420">

## v0.6.1

- Self-updating: Humanoid checks GitHub for a new version at startup, downloads it, verifies it and installs it in the background.
- Settings → Updates to check manually or turn the startup check off.
- Fixes: windows pinned to the canvas can be clicked again, windows can be dragged by their title, summary cards no longer grow too large when zoomed in.

## v0.6.0

- Export a conversation or a whole project to Markdown.
- Pin a chat window to the screen or to the canvas (it then moves and zooms with its bubble).
- Semantic zoom: zoomed out you see just titles, zoomed in you see a short summary of each conversation.
- Branch suggestions: when a conversation drifts to a new topic, Humanoid offers to make it a separate branch.
- Drag a branch onto another conversation in the mind map to move it there.
- PowerPoint (slides and speaker notes) and Excel files can be attached.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.6-canvas-pin.png" alt="Chat window pinned to the canvas" title="Chat window pinned to the canvas" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.6-semantic-zoom.png" alt="Semantic zoom" title="Semantic zoom" width="420">

## v0.5.0

- "Thought pool" background: other projects float behind the canvas as faint 3D silhouettes over a layered dotted floor.
- Light-speed (hyperspace) transition when switching projects.
- Lower CPU use: the background slows down when nothing is happening or the window isn't focused.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.5-hyperspace.png" alt="Hyperspace transition between projects" title="Hyperspace transition between projects" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.5-thought-pool-dark.png" alt="Thought pool in dark mode" title="Thought pool in dark mode" width="420">

## v0.4.0

- Attach files to messages: PDF, images, Word and text files; drag and drop, or paste images with Ctrl+V.
- Large images are shrunk automatically; files are saved next to your conversations.
- Files shared in a parent conversation are also sent to its branches.
- Mind map boxes can be dragged; moving a box moves its whole subtree. "Reset layout" puts them back.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.4-attachments.png" alt="Attaching PDF, image, Word and text files" title="Attaching PDF, image, Word and text files" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.4-drag-map.png" alt="Mind map with Reset layout for dragged boxes" title="Mind map with Reset layout for dragged boxes" width="420">

## v0.3.0

- Branches notice each other: related parts of other branches are found and added to the reply (for example, a question about Hel asked inside the Norse branch).
- Merge two or more conversations into a new one that sees all of them.
- Merged conversations appear in the mind map with dashed links.
- Light and dark mode.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.3-branch-awareness.png" alt="Related parts found in other branches" title="Related parts found in other branches" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.3-dark.png" alt="Dark mode, with a merged conversation (dashed link) in the map" title="Dark mode, with a merged conversation (dashed link) in the map" width="420">

## v0.2.0

- Branch from any message; a branch sees the full text of its parent conversations, not a summary.
- NotebookLM-style mind map that expands and collapses, with pan and zoom like the canvas.
- "What does this conversation know?" panel to turn parent conversations on or off.
- Demo mode without an API key, and an example project to try branching and the mind map.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.2-example.png" alt="Example project and mind map" title="Example project and mind map" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.2-branch.png" alt="Branching from a message" title="Branching from a message" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.2-mindmap-zoom.png" alt="Mind map pan and zoom" title="Mind map pan and zoom" width="420">

## v0.1.0

- First working version for Windows.
- Infinite canvas with draggable conversation bubbles and several chat windows open at once.
- Chat with Claude using your own API key (stored with Windows encryption).
- Conversations saved on your computer in `Documents\Humanoid`, with readable Markdown copies and backups.

<img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.1-chat.png" alt="First chat window" title="First chat window" width="420"> <img src="https://raw.githubusercontent.com/21kg420/humanoid/main/docs/history/v0.1-settings.png" alt="Settings with the API key" title="Settings with the API key" width="420">

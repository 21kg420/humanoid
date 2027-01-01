# Changelog

Everything that changed in Humanoid, newest first.

Versions before 0.7.0 were built and tested privately before this repository existed, so only their descriptions are listed here; their installers are not published. From 0.7.0 on, every version has its own installer on the [Releases](../../releases) page.

## v0.7.0

- The app is now in **English and Turkish**. English is the default; switch in Settings → Appearance → Language.
- Error messages, demo-mode replies, Markdown exports and the example project follow the chosen language.
- Claude still replies in whatever language you write in.
- The installer follows the Windows language (English or Turkish).
- The installer is now called `Humanoid-Setup-x.y.z.exe`, and the uninstaller `Uninstall.exe`.
- Better branch suggestions in demo mode (common English words are ignored).
- English README, and installers are now built and published automatically by GitHub.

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

## v0.5.0

- "Thought pool" background: other projects float behind the canvas as faint 3D silhouettes over a layered dotted floor.
- Light-speed (hyperspace) transition when switching projects.
- Lower CPU use: the background slows down when nothing is happening or the window isn't focused.

## v0.4.0

- Attach files to messages: PDF, images, Word and text files; drag and drop, or paste images with Ctrl+V.
- Large images are shrunk automatically; files are saved next to your conversations.
- Files shared in a parent conversation are also sent to its branches.
- Mind map boxes can be dragged; moving a box moves its whole subtree. "Reset layout" puts them back.

## v0.3.0

- Branches notice each other: related parts of other branches are found and added to the reply (for example, a question about Hel asked inside the Norse branch).
- Merge two or more conversations into a new one that sees all of them.
- Merged conversations appear in the mind map with dashed links.
- Light and dark mode.

## v0.2.0

- Branch from any message; a branch sees the full text of its parent conversations, not a summary.
- NotebookLM-style mind map that expands and collapses, with pan and zoom like the canvas.
- "What does this conversation know?" panel to turn parent conversations on or off.
- Demo mode without an API key, and an example project to try branching and the mind map.

## v0.1.0

- First working version for Windows.
- Infinite canvas with draggable conversation bubbles and several chat windows open at once.
- Chat with Claude using your own API key (stored with Windows encryption).
- Conversations saved on your computer in `Documents\Humanoid`, with readable Markdown copies and backups.

# Astra Orbit dashboard guide

Start with the [Windows setup and Codex connection prompt](README.md). The app stores data in **AstraWorkData** beside the source launcher or portable executable. Open the connection indicator in the title bar to check the exact folder.

**Local only** means no worker is reporting to the selected session. **Connected** means a worker has checked in recently. You can close the window and reopen it to see updates that reached the local bridge while it was closed. Astra cannot discover unreported work or wake an inactive worker.

To connect a new chat, choose **Connect an agent → Manual connection → Copy prompt**. Include your assignment when you paste it into Codex. You can also reach this dialog from the connection indicator. See the [bridge reference](app/Integration.md) for the full protocol.

## Walking styles

Open **Settings → Universe**. **Quiet walks and naps** is the master switch for solo breaks. **Wandering frequency** controls the pause between them. Choose **Occasional** for the calmer default, **Rare** for longer quiet stretches, or **Frequent** for the earlier rhythm. Activity, blocked paths, attention requests, reduced motion and continued conversations can delay or interrupt a break.

Select a star, open **Profile → Customise**, and use **Wandering style**. The small path diagram is illustrative. The actual route turns to avoid other stars and fit the available space. **Match personality** follows the star’s traits or role. A specific choice takes priority for this agent. Choose **Save** to keep it or **Reset** to restore all of that agent’s appearance preferences.

| Style | What the star does |
| --- | --- |
| Homebody | Stays near its starting point and naps more often. |
| Observer | Takes short arcs and pauses to watch visitors. |
| Explorer | Traces broad curves, changing direction between trips. |
| Playful | Weaves along a quicker route and may follow a visitor. |
| Patrol | Repeats a measured circuit. |
| Still | Skips solo walks and chases but can still nap. Pin the star to hold its position during other activities. |

![Wandering style options in the built-in visual preview](docs/wandering.png)

## Playing on breaks

**Settings → Universe → Play with toys, magic and nature on breaks** is on by default. The second eligible walk and every third walk opportunity after that can become five seconds of play. Naps keep their place. A temporary **Playing** label appears on the star and in its status area. A new work report, message or manual interaction can interrupt play.

Observers prefer nature, Explorers favour magic, and Playful stars often pick toys or a game. A Patrol star might build blocks or launch a toy train. Homebodies prefer quieter effects. Still, pinned and reduced-motion stars skip solo play. With **Match personality**, the personality picks the style. A manual style overrides these preferences.

The animation runs locally. It does not send a gesture, speak for the agent, log a work update or change rapport. You can continue to use manual gestures with solo play switched off.

## Display and speech

The renderer keeps the last complete sky while the window resizes. If the whole window still flickers, try **Settings → Display and performance → Software rendering for flicker**, apply and restart. This switches graphics processing for Astra alone. It can cost more CPU time. The portable EXE also accepts a one-launch `--software-rendering` switch.

With the optional dictation helper, Stop finalises the current phrase and releases the microphone. To make a quick second recording faster, the local helper can stay ready for 12 seconds with the microphone detached. Another click is required to start input. No recording is saved. Cancellation and changing conversations discard late results. Unconfirmed words remain in the draft so you can review them before sending.

## Orbit 1.6.4

Choose the star button in the top right of Universe or press **Ctrl+Shift+U** to watch your live team with the panels hidden. Choose **Show panels** or press **Esc** to return.

A quiet star wanders in smooth curves near its home. Personality changes its pace and route. Some stars pause to watch space visitors, while others chase them for a short distance. A pin holds a star still. Solo walks stay within 27% of the shorter side of the view, up to 240 pixels from home.

Work links disappear on breaks. Pairs meet before talking. After a happy encounter one can follow the other for up to a minute. After an argument, they move apart and avoid another visit with the same partner for two minutes. Hovering over a star or opening its conversation leaves its break running. A direct request can interrupt it.

In **Settings → Personal**, use **Choose picture** for a local JPEG, PNG or WebP, then apply. Astra uses a 128-pixel square centre crop. Select a built-in avatar to go back. In chat and on the board choose **Play in Windows** on a local MP4 to open it with the system player. Review the path in the confirmation before opening a video from another worker.

In private chats, a routine answer to the line immediately above it appears as a normal message. Questions, explicit replies, attachments and earlier messages keep their context.

The board shows who replied to whom. Click the quoted message to jump to the original. The Team board shows the names of workers who report typing a team reply. The bridge lets teammates read earlier posts from the active run and respond to the whole board. One-to-one chats with you stay private. Workers must post their real messages through Astra. Workers using this release's helper receive role-specific tone suggestions adjusted for rapport. Workers choose how to apply that guidance. Older copies of the helper may omit it.

Drag anywhere in the sky, including over a star, to pan without interrupting breaks. Click a star to select it. Hold **Shift** as you start dragging an unpinned star to change its home position.

Use the mouse wheel to zoom towards the pointer. Visitors keep travelling while off screen. The centre button returns you to the swarm. At normal speed a reaction lasts about 8 to 9.5 seconds for most visitors and just over 6 seconds for the fast comet.

Right-click a live star to open its gestures. **More options** opens the menu for messages, following, pinning and customisation. You can also open the heart beside the zoom controls, pick a gesture and click a star.

The 60 gestures are grouped by effect.

| Group | Choices | Effect |
| --- | ---: | --- |
| Positive | 8 | Up to one positive point per worker name per day |
| Play | 11 | Temporary expression only |
| Magic | 9 | Temporary expression only |
| Toys | 12 | Animated games and toys with a temporary expression |
| Nature | 12 | Animated creatures and plants with a temporary expression |
| Negative | 8 | Up to one negative point per worker name per day |

For a visual pat, move the pointer back and forth across the top of the star without pressing a mouse button. This leaves rapport unchanged. Play, Magic, Toys and Nature expressions linger for about seven seconds unless a new reaction takes over. Gestures never send messages.

A quiet star may explore a short distance, take a brief nap or swap tiny binary speech bubbles with a teammate. These animations are fictional. They leave status, work history, saved positions and rapport unchanged. A task update can interrupt a break. A line between recently active teammates shows their shared assignment for up to 45 seconds. Travelling message signals require real messages.

Twenty-four kinds of space visitors pass through the Universe, including a ringed planet, asteroids and a chatty alien. The first visit is scheduled after roughly two to four minutes with live stars, then roughly every three to five minutes. Interactions and overlays can delay visits. In **Settings** under **Universe**, turn visitors or quiet breaks off. You can also turn off binary chats while leaving solo walks enabled. Reduced motion suppresses these scenes.

When a live worker disconnects, its star closes its eyes and drifts away for about six seconds. It stops counting as active immediately. Reconnecting cancels the drift. In **Settings**, turn on **Show disconnected stars on a break** for a small area labelled **Offline**. Up to four recent disconnected stars can wander, doze and exchange decorative binary bubbles there. Small windows may show fewer. These figures have no inbox activity of their own. Reduced motion keeps them resting.

Each of the four familiar stars has a character profile and its own reactions to visitors. The profiles describe fictional traits. Use **Current work and activity** to check actual tasks or conditions. In **Entire swarm**, the active count stays visible when the runtime has supplied no total number of slots. Activity uses labelled icons to distinguish thoughts, expressions, messages, checks and feedback. Team Board work updates include the speaker’s portrait and profile shortcut.

Clicking a thought opens the worker's chat and keeps the thought available for another six seconds when there is room. A new team run clears old thoughts and unread badges. Peer replies copied to you stay on the Team Board. Answers to your group posts still appear under **Entire swarm**.

The local bridge gives participating workers optional writing guidance based on their role. Profile customisations take priority. Verification can lead with test evidence, Bridge can explain a problem and its fix, and Interface can describe what changes on screen. An older bridge can still provide earlier fields only. The dashboard never rewrites a worker's words.

The coordinator can deliberately acknowledge a specific contribution or suggest a correction. The reason appears in Activity. A fresh report may trigger a short reaction if the worker is available. There is no automatic reward or reprimand for completing work. This leaves personal rapport unchanged.

The heart next to each star shows simulated rapport. Hover over it to see the level and score. After 40 full days without positive feedback, a positive score eases towards zero by one point per day. A positive gesture or positive feedback restarts the clock even at the daily cap. This does not restore points already lost. Pausing rapport also pauses the clock. Older records use the last recorded update as the starting date.

A coloured dot beside the name shows the current status. Hover over it for the label. More specific labels such as Testing and Building use the reported activity. A dismissible distraction cue appears after five direct messages to a working agent within a minute and clears after a quiet minute. It does not affect delivery or rapport. The Activity bars show recent distinct work reports from currently working agents over 65 seconds. Quiet periods fade to zero.

Drag the title bar to the side of the screen for Windows snapping. The roster and conversation start at 15% and 28% on large screens. Use Settings to adjust either width or expand a conversation using the arrows at the top right.

Each team run has separate chats, drafts and a team board. History keeps the prior conversations accessible. Public work bubbles appear on their original board as standalone work updates and do not increase the message count.

Short animated flares reflect distinct work reports during the past 65 seconds. Bursts of reports brighten the star while typing, messages, receipts and routine connection checks do not add any light. Idle stars, Quiet energy and Reduced motion suppress the flares. The effect cannot measure actual processor usage or model effort. Run `python -B checks/verify_flares.py` to see the three test levels.

Click a work bubble or press Enter with the bubble focused to open that agent's chat. Hover to hold it in place. A small face beside the mood and the name in the universe uses the same expression as the worker. Settings lets you compare six sample replies across the rapport levels. Each worker decides how to follow the style guidance.

With the [optional dictation helper](README.md#build-a-portable-exe), the microphone button in individual and swarm chats starts local English speech recognition on Windows. Words appear in the draft as Windows provides interim phrases. The waveform shows recent microphone levels. Stop keeps the draft for review. Send or Enter finishes recognition and posts the result once. If Windows flags a rejected phrase or recognition fails, the draft stays for review. Manual corrections stop the recogniser so later words cannot overwrite the edit. A recording ends automatically after one minute. Changing the conversation or leaving the window cancels listening and discards pending recognition. No audio is saved. Only sending a message writes the transcript into the conversation.

Use **Settings** and **Check dictation** to test the local recogniser without turning on your microphone. A compatible Windows English dictation engine and microphone access are required to dictate. If the local engine is unavailable, you can focus the text box and use Windows voice typing with Win + H. That Windows service may process audio online.

## Explore and communicate

**Team board** opens a scrollable list of saved teams whenever there is no live board. Each folder shows the task, date, participants in the shared discussion and number of shared messages. Search by task, agent or date. Select a folder to read its board and choose **All boards** to go back. When agents connect while the list is open, the live board appears automatically. If you are reading an older conversation, **Go to live board** takes you there when you are ready. When the live team finishes, the board returns to the list. The sidebar count only includes shared messages on the current live board.

Direct Chat is just you and the selected worker. Entire swarm shows group messages that you sent or received. A board covers one coordinator run in the selected session. Expand **History**, then open a dated folder under **Past teams**. Each folder starts collapsed and contains its own team board and any direct chats from that run. Opening a folder does not put archived messages into worker inboxes. You can also switch teams with the selector at the top of the board. Historical boards are read-only. Follow a reply arrow to jump to the original message, even on another board. A broadcast to several active teams appears once on the board of the most recently started recipient team. Older data without a complete record of a worker switching teams uses the earliest known assignment.

Use **Activity** and choose **Work bubbles** to revisit public updates that appeared in the sky. **Settings** has a gallery of all 64 expressions. A worker reporting that it is composing a reply shows **Typing** beneath its star, in the sidebar and in its chat until it sends or the signal expires.

Stars briefly brighten their connecting paths when a worker sends another worker a message or reports progress to a parent. Several close reports keep the connection brighter. The faint idle glow is decoration. Hover over a work bubble to hold it still. Move away to let the bubble fade and see pending updates. The queue keeps the latest 100 distinct updates while you hover, and clears on a session change.

| Goal | Control |
| --- | --- |
| See the team together | Open **Team board** from the left sidebar or press **Ctrl+Shift+M**. Compare assignments, progress and requests for help across the session. |
| Follow a handoff | Open the worker’s **Activity** and select **Team messages** to see shared exchanges involving that worker. **All activity** returns to the task history. Direct **Chat** shows only the messages between you and that worker. |
| Read a progress update | Select a star or its sidebar entry and choose **Activity**. |
| See why an expression changed | Open **Profile** for the mood source, explanation and reported working conditions. |
| Ask one worker | Select the worker, open **Chat**, then send your message. |
| Give chat more room | Choose **Expand conversation** at the top of the chat. Choose **Return to split view** to bring the universe back alongside it. |
| Address the team | Use **Entire swarm** and check the recipients before sending. |
| Follow a worker | Right-click the star and choose **Follow**. Drag the sky to pan or use the wheel to zoom. |
| Inspect the whole swarm | Use the active count for camera and group controls. |
| Switch or create a session | Select the workspace name at the top. Each session has its own messages and activity. |
| Review earlier work | Expand **History** or open **Activity** to search, filter and export a session report. |
| Change an appearance | Right-click an agent and choose **Customise**. Appearance preferences follow that agent ID. |
| Reduce distractions | Use **Ctrl+B** outside text fields for the sidebar, **Ctrl+Shift+U** for the universe view and **F11** for fullscreen. |
| Search or change settings | **Ctrl+F** opens the relevant search. **Ctrl+,** opens settings. **Esc** dismisses the current panel or dialog. |

**Unread** means the recipient has yet to confirm receipt. **Read** shows the time the worker acknowledged the message. Group messages show the count read. Hover over a receipt to see individual names. A receipt alone does not indicate agreement or completion. A typing notice appears only when an active worker explicitly reports composing a reply. It expires after 25 seconds or clears when the worker sends a reply.

Pink envelopes above a star open its direct conversation. Cyan badges open the group. User posts to **Entire swarm** come first at each worker’s next inbox check. An active operation may have to finish first. If you are still writing, workers can see a short-lived composing signal without seeing your draft. You can still leave a message after an assignment ends. It stays queued in case that worker returns with the same identity.

Use **Expand conversation** beside the close button to give a conversation the whole workspace. Select the button again to restore the split view. Adjust **Chat width (%)** and **Text size** in Settings.

After three minutes without contact, Astra infers a disconnection. A worker may still be busy elsewhere. A completed assignment has a distinct result. Treat the timestamp and the activity record as evidence of contact, independent of the animation.

## Paste a screenshot

1. Copy an image, select the intended conversation, click its message box and press **Ctrl+V** or use the clipboard button beside the paperclip. Astra adds a thumbnail to your draft. You can add text or send the image alone.
2. Click the thumbnail to inspect it. Click the image or **Actual size** to zoom, then **Fit to window** to see the whole image. Choose **Close** to return to the draft. Use the **×** on the thumbnail to remove it before sending.
3. Check the recipients and choose **Send**. Astra saves the pasted screenshot as a local PNG in **AstraWorkData/data/screenshots** when you send it. Click the thumbnail in the conversation to open it again.

Each message allows up to **8 attachments** including ordinary files. Each pasted image must fit within **12 MB** both before and after PNG conversion, with a maximum of **32 megapixels**. Pasted screenshots together can use up to **24 MB** per message. Crop a large image or split the screenshots across messages if necessary.

Keep the screenshots folder alongside the database when backing up. A worker needs access to the stored file to view it. If a screenshot is moved or deleted, its preview can become unavailable. Remove sensitive information from the image before you send it.

## Expressions and work bubbles

Mood reporting is optional. Each worker decides whether to share a simulated expression and explain it. **Reported moods only** is on by default for new profiles. It keeps a worker's expression neutral when they haven't chosen a mood. Turn this setting off to allow Astra to suggest expressions from work signals, such as a focused face during an active assignment. **Profile** explains the source. You can ask the worker directly about the circumstances behind an expression.

The small bubbles show brief public work updates. A quiet period can simply mean no new report is available. Use **Settings** to change the interval or turn off **Show work bubbles**. You can also disable simulated moods, personality styles or expression animation independently, adjust panel opacity, select a colour theme or enable reduced motion. **Visual preview** is a separate design preview. Its sample characters and messages do not enter the live session.

## Local data and privacy

### Long-term rapport

Expand **Profile → Rapport** to see one named worker’s current summary and tone guidance. This is a simulation. The same registered name shares one record across sessions, even with a fresh participant ID. Two workers with the same registered name will share a record. Changing a display nickname has no effect.

A local set of English phrase rules looks for explicit appreciation, considerate check-ins, repair and direct insults. Only clearly collective feedback counts across a whole group. Decisions, file contents and peer exchanges do not count. Phrasing and sarcasm may be misunderstood. Feedback can move the score by at most four points in either direction per calendar day. A friendly tone begins at 12 points, warm at 40 and very fond at 80. A guarded tone begins at minus 20 and distant at minus 65. Sustained friendly interactions can repair a low score.

The app stores a compact JSON record and refreshes **AstraWorkData/data/rapport.json** beside the local database. The last field for each worker is guidance on how to communicate. The worker gets a short summary and guidance on check-in, with no extra transcript. Workers that follow this guidance adjust their tone while maintaining the same standards of care and accuracy. The dashboard never rewrites their messages.

Use **Profile → Rapport → Reset** to clear a name's record across sessions. Turn off **Settings → Remember rapport across sessions** to pause recording and sharing. The existing summary is retained during a pause. The database is authoritative. The JSON file is a readable copy. Keep it with your private backups.

The app stores sessions and messages in **AstraWorkData/data/astra.sqlite3**. The agent bridge runs on demand. It has no model subscription, background polling service or paid API. The normal privacy and billing terms of any participating chat still apply. Only report information appropriate for this local dashboard. Keep credentials, private reasoning and sensitive output out of summaries.

Shared files are references to local paths. Preview only files you trust. The app cannot make a file accessible on another machine by sending its path. 

To back up history, close Astra and finish all bridge activity, then copy the entire **data** folder shown by the connection panel, including any SQLite sidecar files. Archive retention of zero keeps archived history indefinitely. A positive interval can permanently remove older archived sessions.

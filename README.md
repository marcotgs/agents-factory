# Agent Factory for Orca

Open **Agent Factory** in Orca’s right sidebar. The live floor draws a separate SVG machine for each agent. Each working agent receives one amber parcel from the conveyor. Its machine processes that parcel while Orca reports Working, pauses while the agent waits, and sends it along the output belt once Orca reports Done. The arm uses the 3.2-second motion timing and the parcel spends at least 10 seconds on the machine. A live parcel travels from a Claude subagent to its parent when the panel observes a new “Message from” receipt for that child. Delivered parcels stay visible on the receiving machine for 10 seconds. Switching workspaces resumes each parcel queue and any handoff already in progress. The first visit establishes the starting point for new deliveries.

The production floor picks its layout from the current roster and task titles. A two-agent review can use the Review bench, while a three-agent rework task can use the Repair loop. When no workflow matches, the agent count determines the layout. The toolbar shows the reason. Each floor holds up to five agents from one workspace. In the worker editions, clicking a live machine focuses that exact terminal pane in Orca. Select a roster entry to inspect the session inside the panel. Orca’s current plugin API exposes terminal-pane focus only.

Claude Code background agents found in the terminal’s launch receipts and task monitor appear as separate machines. For local Claude sessions, the worker follows Codex review commands in the session transcript, reads the model from the review output header, and uses the main Claude agent’s own activity to assign parcels. Selecting a child focuses its parent terminal. When a background agent exits, it leaves the roster. A machine already processing its parcel finishes delivery before it disappears. The roster shows “Last seen” when the terminal no longer reports a child’s activity and no completion was observed.

Choose **Preview handoffs** to follow the detected layout or browse the 15 examples. Vacant preview slots use names prefixed with “Demo”. The live roster continues updating. **Next handoff** advances the route, and dragging **Handoff cycle** pauses at that point. **Back to live** restores the activity view. A preview does not send messages or indicate that the participants actually communicated.

## Local installation

Run `orca plugin install . --json` from this folder. Review the access summary and repeat the command with Orca’s approval fingerprint. Open the sidebar panel with `orca plugin open local.agent-factory --panel agent-factory --json`.

A local worker reads Orca’s workspace and agent lists. The panel saves machine names with plugin storage. There is no build step. Run `orca plugin test . --json` for the identity, layout, and workspace-discovery tests.

Artwork and animation are drawn locally. The conveyor, inserter and splitter layout is inspired by [pstack’s Playbooks, Explained as Factorio Factories](https://alexop.dev/posts/pstack-playbooks-as-factories/).

For the focused-workspace edition with automatic model detection, run `node scripts/prepare-workspace.mjs --models` and install `.orca/workspace-models`. Its trusted worker requests workspace, agent and terminal read access, plus `workspace:write` for terminal focus. It checks the agent’s terminal for a model field or a recognized Codex or Claude Code status line. Both worker editions also run `orca agent list` to discover open local chats. They look up the selected model by session ID in Orca’s local session database using a read-only connection. Visible panels refresh every ten seconds. The inspector accepts an optional fallback label when a session does not report a model.

For the focused sandboxed edition, run `node scripts/prepare-workspace.mjs` and install `.orca/workspace-edition`. This edition uses the workspace and agent read grants and saves animation progress in the plugin’s own storage. Models are available when supplied by the host or entered in the inspector. The focused model edition keeps animation progress in its worker while Orca is running. Both focused editions keep manual labels for the open panel session.

Open `examples/machine-layouts.html` in a browser for 15 simulated layouts with named agents and example models.

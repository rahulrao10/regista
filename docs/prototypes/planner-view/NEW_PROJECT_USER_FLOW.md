# New project creation — G3 user flow

**Status:** UI design proposal for review  
**Scope:** Project creation, requirements intake, and Reggie conversation handoff. Backend implementation follows UI approval.

Related requirements — [FR-003/004, FR-033–035 and FR-040–049](../../specs/02_FUNCTIONAL_REQUIREMENTS.md). This proposal evolves the create-project modal in [UI-02 and the Planner interaction in UI-10/11](../../specs/03_UI_UX_SPECIFICATION.md). It does not change the accepted backend contracts or approval rules. Document upload is proposed for this flow; the existing FR-033 baseline defers ingestion.

## 1. Entry points

Selecting **New project** in Projects or the workspace rail opens a dedicated page within the Regista shell. The first screen presents two equally clear choices.

- **Create manually** — open a blank project details form.
- **Create with Reggie** — open a conversational intake experience in the main canvas.

A user can also ask the existing Reggie sidebar to start a new project from any authorized workspace view. Reggie offers to open the same dedicated creation page with the current conversation. Project creation remains limited to authorized leads/admins.

## 2. Flow

```mermaid
flowchart TD
 A[New project] --> B[Create manually]
 A --> C[Create with Reggie]
 G[Ask Reggie from any workspace view] --> C
 B --> D[Editable project draft]
 C --> H[Describe project and/or upload requirements]
 H --> I[Generate grounded title and brief]
 I --> D
 D <-->|Open or expand Reggie; return to details| J[Same conversation and draft]
 D --> K[Review details and resolve required fields]
 K --> L[Create project]
 L --> M[Project workspace and optional Planner]
 M --> N[Review and approve proposed tasks and assignments]
```

Both paths converge on one editable project draft. Users can switch between them at any time before creation without re-entering information.

## 3. Manual creation

1. Show the full-page project details form.
2. The user enters project information and optionally attaches requirements.
3. An **Ask Reggie** action opens the contextual sidebar. The assistant can use current form values and selected documents to help fill or revise the draft.
4. The user may edit all fields, leave optional fields blank, or continue in chat.
5. Validate required fields on submission. Once the user selects **Create project**, navigate to the newly created workspace if creation succeeds.

Manual creation requires no assistant interaction. Team selection and task generation are available as a subsequent planning step when desired.

## 4. Reggie-assisted creation

1. Show a friendly conversational intake in the main area with a large message composer and document attachment control. Suggested initial copy: “What are we building? Tell me about your project or share a requirements document.”
2. Accept free-form description, one or more requirements documents, or both. Show attachment chips with filename, removal, upload/reading status, and a recoverable error state. The UI must support document upload; actual extraction and supported format limits are determined during backend integration.
3. Reggie reads the provided context and prepares an editable project title and brief. Additional source-supported field values may be filled in when explicitly present. Preserve unprovided fields as empty.
4. Show the draft on the project details page as soon as it is ready. Move the active conversation into the right-hand Reggie sidebar and display the actual draft values in the central form.
5. Reggie may suggest a clarification when a required value is missing. Users can answer in the sidebar or type directly into the appropriate form field.
6. The user reviews/edits the draft and explicitly selects **Create project**.

Example:

> User: “We want to build a mobile trail discovery app. It should support searching trails and saving favourites.”  
> Reggie: “I've put together the first draft. You can review it here. We can add a target date or team whenever you're ready.”

The proposed title could be “Mobile Trail Discovery” and the brief could summarize search and favourites. Without a specified deadline or team, those fields remain empty. No employees are assigned and no issues are created at this stage.

## 5. Shared project draft

| Field | Manual entry | Reggie-assisted behavior |
| --- | --- | --- |
| Project title | Editable | Use the specified title or propose a concise title derived from the supplied context; empty if no usable context |
| Project brief / objective | Editable | Summarize the supplied requirements; empty if no usable context |
| Project key | Editable in accordance with existing workspace key rules | Populate only if specified or entered by the user; leave empty otherwise and explain any required validation |
| Description | Editable | Populate only if supported by input |
| Scope / exclusions / constraints | Editable where exposed | Populate only supported values; keep the rest empty |
| Target date / planning window | Optional, editable | Empty unless specified or later confirmed |
| Requirements documents | Add/remove/inspect | Show the same attachments in form and conversation |
| Members / team | Select authorized members where exposed | Empty until supplied or explicitly selected; suggestions alone do not select anyone |

Required fields are indicated using the existing form conventions. Unspecified optional fields stay visibly empty, with neutral placeholders such as “Select a date”. Never enter artificial dates, assume a roster, or invent scope to make a form appear complete. Priority, story points, issue hierarchy, and employee assignments belong to the subsequent Planner draft review. Unknown values must remain visibly uncertain until resolved under the existing planning rules.

Generated values are normal editable form values. A small source or “Suggested by Reggie” indicator may be used for generated fields. User-entered values must not be silently overwritten by a new generation. For a proposed conflicting change, preview the new value and allow Apply / Keep current or ask the user to confirm the change.

## 6. Conversational handoff

The main-canvas conversation and the right sidebar are two presentations of the same conversation, scoped to the active project draft.

- When generation finishes, transition to the details form with the sidebar open. Keep the full transcript, user messages, assistant messages, selected attachments and any unfinished input.
- Use context label **New project · Draft** in the sidebar so it is clear which draft is being edited.
- **Expand chat** returns to the full conversational intake view. **Back to project details** restores the form with all current values.
- Closing the sidebar expands the form and retains the conversation. Reopening restores the existing transcript and draft context.
- A chat command such as “Change the title to Trail Explorer” updates the visible draft field immediately following the accepted edit. A manual title edit is reflected in Reggie's next reply and draft context.
- Uploading/removing a file in either view updates the same attachment list.
- Preserve the most recent scroll position and focus where practical. Provide keyboard and narrow-screen navigation. On narrow screens, use a full-screen chat view and explicit back action.
- After successful creation, the proposed UI keeps the conversation available from the newly created project's Reggie sidebar and switches the context label to that project. The exact persistence, routing and session association are backend decisions.
- Navigating away should preserve the active in-session draft or give a clear discard choice. Do not promise cross-device or cross-refresh persistence until implemented.

## 7. Project details layout

```text
Workspace rail | New project / Project details         | Reggie
               | Back to creation options             | Expand chat   Close
               |                                      | New project · Draft
               | Project title [                   ]  | Conversation so far
               | Project key   [                   ]  | ...
               | Project brief [                   ]  | ...
               | Description   [                   ]  |
               | Target date   [                   ]  |
               | Requirements  [Upload documents]     |
               | Team          [Select members]       | [Attach] Ask Reggie
               | Cancel               Create project  |
```

Use the existing Regista shell, semantic theme tokens, form controls and accessible focus states. Keep the form spacious and editable while the sidebar is open. Chat-first intake should use the main canvas, a welcoming headline and natural language composer, with minimal surrounding chrome.

## 8. UI states and review checks

| Scenario | Expected behavior |
| --- | --- |
| New project without chat | User completes the form and creates the project through the manual path |
| Document-only input | Reggie proposes title/brief grounded in document; unspecified fields remain empty |
| Text-only input | Reggie proposes title/brief without requiring an upload |
| Empty or unreadable input | Clarification or upload error; form remains usable with empty fields |
| Generation pending / failed | Show reading or drafting state with retry/cancel where available; retain attachments and form |
| Form edited before generation completes | Keep user edits; any conflicting suggestion requires an explicit choice |
| Expand / close / reopen chat | Same draft, messages and attachments visible; no lost progress |
| Missing required field | Inline validation, focused error, no false success |
| Successful create | Navigate to project with contextual Reggie sidebar available |
| Failed create | Remain on form; preserve edits and conversation; show retryable error |
| Plan generation | Continue through existing Planner reviews; no task or assignment publication without explicit approval |

These are proposed UI acceptance checks for the next design iteration. The existing standalone preview still uses the earlier brief/team/review wizard. This document records the target behavior and is not a claim that the prototype or production app already implements it.

## 9. Deferred backend decisions

- Conversation/session identity, persistence, and draft-to-project handoff across routes.
- Attachment upload, parsing, document versioning, source references and retention.
- Structured model output, streaming progress, validation, conflict handling and draft mutation APIs.
- Permissions, project key validation, project creation and canonical Planner invocation using the existing WorkspaceApi boundary.
- Approval of proposed issue and assignment revisions, audit history and failure/retry semantics.

UI-first implementation should demonstrate the above interactions with clearly labeled fixture data. No real project mutations should be fabricated in a live environment.

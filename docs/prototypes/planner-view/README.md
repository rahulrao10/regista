# Regista planner view

This standalone G3 design prototype demonstrates the assistant alongside the workspace and a full-page project planning flow. The assistant uses scripted commands and local estimates. It never calls the Regista API or assigns work to real employees.

## Run locally

From the repository root, run the following command with Python 3.9 or later.

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory docs/prototypes/planner-view
```

Open [the planner preview](http://127.0.0.1:4173/). A static HTTP server is needed for the PDF modules. No app build, database or API credentials are required.

## Review the interactions

1. On Atlas Mobile, choose **Assign ATL-33 to Asha**. Enter “Make it high priority” and confirm the same issue changes. Choose **Undo change** to revert the priority.
2. Choose **Show blocked issues** to see why ATL-32 depends on ATL-35.
3. Select **New project** and **Try a sample brief**. Choose the team, then draft the plan. Starting with fresh data and the full team, the sample produces five issues totaling 20 points. Review priority, points and owner before selecting **Create project**.
4. Try a brief with one requirement per line. Text extraction supports TXT, Markdown, DOCX and text-based PDF files up to 5 MB each. The preview retains up to 35,000 characters per document and drafts from up to 12 lines or sentences. It does not perform OCR.

Use sample documents only. Project data and extracted text can persist in browser storage on this origin. **Settings → Reset demo data** clears saved prototype changes.

## Integration boundary

This folder is a design reference. Production integration should use the typed WorkspaceApi, shared domain rules and the approval flow described in the [Regista specifications](../../specs/00_README.md). The prototype's local data and command parser are isolated from the application.

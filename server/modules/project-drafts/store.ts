import { MongoServerError, type ClientSession, type Db } from "mongodb";
import { WorkspaceApiError } from "@shared/contracts";
import type {
  AcceptedProjectBrief, PreviewEpic, PreviewPerson, PreviewStory, PreviewTask,
  ProjectDraftResult, ProjectDraftSummary, ProjectDraftVersion, ReviewProjectDraft,
  SaveProjectBrief, SavedProjectDraft,
} from "@shared/contracts/project-draft";
import { getDb, withTransaction } from "../../db/client";

export type DraftOwner = { workspaceId: string; userId: string };

type Draft = DraftOwner & {
  _id: string;
  revision: number;
  updatedAt: string;
  brief: AcceptedProjectBrief;
  reviewed: boolean;
  generation: Pick<ProjectDraftResult, "questions" | "window"> | null;
};

type PlanItem = { draftId: string; parentId: string | null; position: number } &
  (Omit<PreviewEpic, "stories"> | Omit<PreviewStory, "tasks"> | PreviewTask);
type TeamMember = PreviewPerson & { draftId: string; position: number };

const contracts = (db: Db) => db.collection<Draft>("projectDrafts");
const items = (db: Db) => db.collection<PlanItem>("projectDraftItems");
const team = (db: Db) => db.collection<TeamMember>("projectDraftTeam");

function conflict(): never {
  throw new WorkspaceApiError({ status: 409, code: "VERSION_CONFLICT", message: "This draft changed. Reopen the saved draft to continue." });
}

async function findDraft(db: Db, owner: DraftOwner, id: string, session?: ClientSession) {
  const draft = await contracts(db).findOne({ _id: id, ...owner }, { session });
  if (!draft) throw new WorkspaceApiError({ status: 404, code: "NOT_FOUND", message: "That saved draft is unavailable." });
  return draft;
}

async function readResult(db: Db, draft: Draft, session: ClientSession): Promise<ProjectDraftResult | null> {
  if (!draft.generation) return null;
  const draftId = draft._id;
  const rows = await items(db).find({ draftId }, { session }).sort({ position: 1 }).toArray();
  const members = await team(db).find({ draftId }, { session }).sort({ position: 1 }).toArray();
  const plan = rows.flatMap((epic): PreviewEpic[] => epic.type === "EPIC" ? [{
    id: epic.id, type: epic.type, title: epic.title,
    stories: rows.flatMap((story): PreviewStory[] => story.type === "STORY" && story.parentId === epic.id ? [{
      id: story.id, type: story.type, title: story.title, source: story.source,
      tasks: rows.flatMap((task): PreviewTask[] => task.type === "SUBTASK" && task.parentId === story.id ? [{
        id: task.id, type: task.type, title: task.title, skill: task.skill, points: task.points, assigneeId: task.assigneeId,
      }] : []),
    }] : []),
  }] : []);
  return {
    ...draft.generation, plan,
    team: members.map(({ id, name, skills, remaining }) => ({ id, name, skills, remaining })),
  };
}

function snapshot(draft: Draft, result: ProjectDraftResult | null): SavedProjectDraft {
  return { id: draft._id, revision: draft.revision, brief: draft.brief, reviewed: draft.reviewed, result };
}

function versionFilter(owner: DraftOwner, version: ProjectDraftVersion) {
  return { _id: version.id, ...owner, revision: version.revision };
}

async function clearPlan(db: Db, session: ClientSession, draftId: string) {
  await items(db).deleteMany({ draftId }, { session });
  await team(db).deleteMany({ draftId }, { session });
}

// Reggie can only load accepted context and save validated drafts for the authenticated owner.
export const projectDraftStore = {
  async list(owner: DraftOwner): Promise<ProjectDraftSummary[]> {
    const drafts = await contracts(await getDb()).find(owner)
      .project<Pick<Draft, "_id" | "revision" | "updatedAt"> & { brief: Pick<AcceptedProjectBrief, "title"> }>(
        { "brief.title": 1, revision: 1, updatedAt: 1 },
      ).sort({ updatedAt: -1 }).toArray();
    return drafts.map(({ _id: id, brief, revision, updatedAt }) => ({ id, title: brief.title, revision, updatedAt }));
  },

  async load(owner: DraftOwner, id: string): Promise<SavedProjectDraft> {
    return withTransaction(async (session, db) => {
      const draft = await findDraft(db, owner, id, session);
      return snapshot(draft, await readResult(db, draft, session));
    });
  },

  async accept(owner: DraftOwner, input: SaveProjectBrief): Promise<SavedProjectDraft> {
    try {
      return await withTransaction(async (session, db) => {
        const current = await contracts(db).findOne({ _id: input.id, ...owner }, { session });
        if (current && JSON.stringify(current.brief) === JSON.stringify(input.brief)) {
          return snapshot(current, await readResult(db, current, session));
        }
        const next = {
          ...owner, brief: input.brief, updatedAt: new Date().toISOString(),
          reviewed: false, generation: null, revision: input.revision + 1,
        };
        if (!current && input.revision === 0) {
          await contracts(db).insertOne({ _id: input.id, ...next }, { session });
        } else {
          const write = await contracts(db).updateOne(versionFilter(owner, input), { $set: next }, { session });
          if (!write.matchedCount) conflict();
          await clearPlan(db, session, input.id);
        }
        return snapshot({ _id: input.id, ...next }, null);
      });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) conflict();
      throw error;
    }
  },

  async readBrief(owner: DraftOwner, version: ProjectDraftVersion): Promise<AcceptedProjectBrief> {
    const draft = await findDraft(await getDb(), owner, version.id);
    if (draft.revision !== version.revision) conflict();
    return draft.brief;
  },

  async savePlan(owner: DraftOwner, version: ProjectDraftVersion, result: ProjectDraftResult): Promise<SavedProjectDraft> {
    return withTransaction(async (session, db) => {
      const updated = await contracts(db).findOneAndUpdate(versionFilter(owner, version), {
        $set: {
          updatedAt: new Date().toISOString(), generation: { questions: result.questions, window: result.window },
          reviewed: false,
        },
        $inc: { revision: 1 },
      }, { session, returnDocument: "after" });
      if (!updated) conflict();

      const draftId = version.id;
      await clearPlan(db, session, draftId);
      const rows: PlanItem[] = [];
      result.plan.forEach(({ stories, ...epic }, position) => {
        rows.push({ ...epic, draftId, parentId: null, position });
        stories.forEach(({ tasks, ...story }, position) => {
          rows.push({ ...story, draftId, parentId: epic.id, position });
          tasks.forEach((task, position) => rows.push({ ...task, draftId, parentId: story.id, position }));
        });
      });
      if (rows.length) await items(db).insertMany(rows, { session });
      if (result.team.length) await team(db).insertMany(result.team.map((person, position) => ({ ...person, draftId, position })), { session });
      return snapshot(updated, result);
    });
  },

  async review(owner: DraftOwner, input: ReviewProjectDraft): Promise<SavedProjectDraft> {
    return withTransaction(async (session, db) => {
      const draft = await findDraft(db, owner, input.id, session);
      if (draft.revision !== input.revision) conflict();
      const draftId = input.id;
      const rows = await items(db).find({ draftId }, { session }).toArray();
      if (!rows.length || draft.generation?.questions.length ||
          rows.length !== Object.keys(input.titles).length || rows.some(({ id }) => !Object.prototype.hasOwnProperty.call(input.titles, id))) {
        throw new WorkspaceApiError({ status: 400, code: "VALIDATION_ERROR", message: "Review each saved issue and resolve any open questions first." });
      }
      const updated = await contracts(db).findOneAndUpdate(versionFilter(owner, input), {
        $set: { updatedAt: new Date().toISOString(), reviewed: true }, $inc: { revision: 1 },
      }, { session, returnDocument: "after" });
      if (!updated) conflict();
      await items(db).bulkWrite(rows.map(({ id }) => ({
        updateOne: { filter: { draftId, id }, update: { $set: { title: input.titles[id] } } },
      })), { session });
      return snapshot(updated, await readResult(db, updated, session));
    });
  },
};

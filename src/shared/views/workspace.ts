export type MissionParts = {
  why: string;
  success: string[];
  notNow: string[];
  frame: string[];
};

export type ConfirmedBy = 'kid' | 'parents';

export type Mission = MissionParts & { confirmedBy: ConfirmedBy; updated: string };

export type MissionEntry = Mission | { postponed: string };

export type Author = 'ibis' | 'parents';

export type GlossaryTerm = {
  id: string;
  subject: string;
  term: string;
  definition: string;
  avoid: string[];
  evidence: string;
  created: string;
  updated: string;
};

export type ReportedGap = {
  id: string;
  subject: string;
  topicId?: string;
  text: string;
  by: Author;
  created: string;
  closed?: string;
};

export type ContactRole = 'teacher' | 'parents' | 'class' | 'other';

export type Contact = {
  id: string;
  subject?: string;
  role: ContactRole;
  name: string;
  reach: string;
};

export type SourceNotesFile = {
  purposes: Record<string, string>;
  gaps: ReportedGap[];
  contacts: Contact[];
  rejected?: string[];
};

export type SheetFeedbackReason = 'otherWay' | 'looksDifferent' | 'tooHard' | 'tooEasy' | 'unclear';

export const SCHOOL_WAY_INTRO = 'So macht ihr es in der Schule:';

export type NoteFeedback = {
  reason: SheetFeedbackReason;
  sheetId: string;
  code: string;
  n?: number;
  taskId?: string;
  question?: string;
  level?: number;
  photo?: string;
};

export type WorkspaceNote = Note & { reason?: string };

export type Note = {
  id: string;
  subject?: string;
  topicId?: string;
  text: string;
  by: Author | 'kid';
  feedback?: NoteFeedback;
  created: string;
  updated: string;
};

export type RecordKind = 'understood' | 'priorKnowledge' | 'misconceptionCorrected' | 'wobbling' | 'missionChanged';

export type LearningRecord = {
  number: number;
  subject: string;
  topicIds: string[];
  kind: RecordKind;
  title: string;
  text: string;
  evidence?: string;
  implications?: string;
  itemIds?: string[];
  supersededBy?: number;
  created: string;
  by: 'ibis' | 'parents' | 'app';
};

export type WorkspaceSource = {
  materialId: string;
  title: string;
  purpose?: string;
  web?: { summary: string; sender: string; url?: string };
};

export type WorkspaceFind = { title: string; topicId?: string; status: 'searching' | 'waiting' };

export type WorkspaceTopic = {
  id: string;
  name: string;
  status: 'active' | 'done';
  method: string;
  methodBy?: 'ibis' | 'parents';
  objectives: string[];
  sources: WorkspaceSource[];
};

export type WorkspaceGap = { id?: string; topicId?: string; topic?: string; text: string; reported: boolean };

export type SubjectWorkspace = {
  subject: { id: string; name: string };
  methods: { id: string; name: string; kind: 'rounds' | 'teaching' }[];
  mission: Mission | null;
  missionPostponed: string | null;
  frame: { maxMinutes: number; freeDays: number[]; book: string };
  topics: WorkspaceTopic[];
  sourcesWithoutTopic: WorkspaceSource[];
  gaps: WorkspaceGap[];
  finds: WorkspaceFind[];
  closedGaps: ReportedGap[];
  contacts: Contact[];
  records: LearningRecord[];
  glossary: GlossaryTerm[];
  notes: WorkspaceNote[];
};

export type SubjectPageView = Pick<SubjectWorkspace, 'mission' | 'missionPostponed' | 'gaps' | 'finds'> & {
  topics: Pick<WorkspaceTopic, 'id' | 'name' | 'objectives' | 'sources'>[];
  sourcesWithoutTopic: WorkspaceSource[];
  glossary: Pick<GlossaryTerm, 'id' | 'term' | 'definition'>[];
  records: Pick<LearningRecord, 'number' | 'kind' | 'title' | 'text' | 'topicIds'>[];
  contacts: Pick<Contact, 'id' | 'role' | 'name'>[];
  notes: Pick<Note, 'id' | 'text'>[];
  mockExam: boolean;
};

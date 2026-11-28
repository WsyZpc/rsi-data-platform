import siteSchema from './data-center-site-model.json';

type ReviewTask = {
  taskId: string;
  taskDir: string;
  materials: 'environment/files' | 'environment/filesystem';
  flow: 'ENTITY_REVIEW' | 'LANDSCAPE_REVIEW' | 'ESTIMATE_REVIEW' | 'FIRE_VALIDATION_REVIEW' | 'SITE_REVIEW';
  schema: string;
  baseline: number | null;
  recorded: number | null;
  possible: number;
  scoreMethod: string;
};

export const pleReviewTasks = {
  les: {
    taskId: 'les-mesh-resolution',
    taskDir: 'les-mesh-resolution/environment/files',
    materials: 'environment/files',
    flow: 'ENTITY_REVIEW',
    schema: 'docx',
    baseline: 2,
    recorded: 51,
    possible: 82,
    scoreMethod: '原评分器回放',
  },
  fill: {
    taskId: 'fill-compaction-acceptance',
    taskDir: 'fill-compaction-acceptance',
    materials: 'environment/files',
    flow: 'ENTITY_REVIEW',
    schema: JSON.stringify({ format: 'docx' }),
    baseline: 15,
    recorded: 78,
    possible: 108,
    scoreMethod: '固定回复回放',
  },
  landscape: {
    taskId: 'landscape-sheet-revision',
    taskDir: 'landscape-sheet-revision',
    materials: 'environment/filesystem',
    flow: 'LANDSCAPE_REVIEW',
    schema: JSON.stringify({ format: 'docx', artifact_filename: 'Memo_to_Callaway_L4_Revision.docx' }),
    baseline: 12,
    recorded: 72,
    possible: 77,
    scoreMethod: '最新备忘录复评分',
  },
  estimate: {
    taskId: 'engineers-estimate-check',
    taskDir: 'engineers-estimate-check/environment/files',
    materials: 'environment/files',
    flow: 'ESTIMATE_REVIEW',
    schema: JSON.stringify({ format: 'docx' }),
    baseline: 2,
    recorded: 25,
    possible: 46,
    scoreMethod: '本地单题实测',
  },
  fire: {
    taskId: 'fire-test-validation-memo',
    taskDir: 'fire-test-validation-memo/environment/filesystem',
    materials: 'environment/filesystem',
    flow: 'FIRE_VALIDATION_REVIEW',
    schema: 'docx',
    baseline: 52,
    recorded: 75,
    possible: 208,
    scoreMethod: '早期备忘录复评分',
  },
  site: {
    taskId: 'data-center-site-model',
    taskDir: 'data-center-site-model/environment/filesystem/frontier__DCBim__p6_002',
    materials: 'environment/filesystem',
    flow: 'SITE_REVIEW',
    schema: JSON.stringify(siteSchema),
    baseline: null,
    recorded: null,
    possible: 1,
    scoreMethod: '使用人工布置方案生成并复评',
  },
} as const satisfies Record<string, ReviewTask>;

export type PleReviewTaskId = keyof typeof pleReviewTasks;

export type PleCaseFeedback = {
  id: string;
  issue: string;
  criteria: string;
  status: string;
};

export type PlePhysicalCheck = {
  claimId: string;
  status: string;
  expectedValue: number | null;
  unit: string | null;
  residuals: { role: string; code: string }[];
};

export type PleReviewResult = {
  status: string;
  retries: number | null;
  coverage: { covered: number; required: number } | null;
  schemaOk: boolean | null;
  artifactError: string | null;
  ifcCounts: { buildings: number; networks: number } | null;
  artifactPath: string | null;
  traceId: string | null;
  decisionReason: string | null;
  physicalChecks: PlePhysicalCheck[];
  physicalPatch: { status: string; calls: number | null } | null;
  grading: PleGradingResult;
};

export type PleGradingResult =
  | { state: 'measured'; score: number; points: number | null; maximum: number | null;
      engineering?: { feasible: boolean | null; constraints: { satisfied: number; total: number } | null } }
  | { state: 'unmeasured' | 'error' | 'skipped'; message: string };

export type PleReviewRun =
  | { id: string; state: 'running' }
  | { id: string; state: 'finished'; result: PleReviewResult }
  | { id: string; state: 'failed'; message: string };

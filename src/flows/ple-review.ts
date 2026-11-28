type ReviewTask = {
  taskId: string;
  taskDir: string;
  materials: 'environment/files' | 'environment/filesystem';
  flow: 'ENTITY_REVIEW' | 'LANDSCAPE_REVIEW' | 'ESTIMATE_REVIEW' | 'FIRE_VALIDATION_REVIEW';
  schema: string;
  baseline: number;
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
    recorded: 7,
    possible: 82,
    scoreMethod: '历史回放',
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
    recorded: 65,
    possible: 77,
    scoreMethod: '自动清单版',
  },
  estimate: {
    taskId: 'engineers-estimate-check',
    taskDir: 'engineers-estimate-check/environment/files',
    materials: 'environment/files',
    flow: 'ESTIMATE_REVIEW',
    schema: JSON.stringify({ format: 'docx' }),
    baseline: 3,
    recorded: 2,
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
    recorded: null,
    possible: 208,
    scoreMethod: '新版待评分',
  },
} as const satisfies Record<string, ReviewTask>;

export type PleReviewTaskId = keyof typeof pleReviewTasks;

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
  artifactPath: string | null;
  traceId: string | null;
  decisionReason: string | null;
  physicalChecks: PlePhysicalCheck[];
  physicalPatch: { status: string; calls: number | null } | null;
};

export type PleReviewRun =
  | { id: string; state: 'running' }
  | { id: string; state: 'finished'; result: PleReviewResult }
  | { id: string; state: 'failed'; message: string };

import crypto from 'node:crypto';
import type { AppLogEntry, DeveloperIncident, DeveloperFixProposal, DeveloperScanRun } from '../src/shared/types.ts';
import { invokeLLM, listLLMModels } from './_core/llm.ts';
import { store } from './store.ts';

const MODEL_CANDIDATES = ['gpt-6.1-sol', 'gpt-6-sol', 'gpt-5.5', 'gpt-5-mini'];
const now = () => new Date().toISOString();
const fingerprintFor = (log: AppLogEntry) => crypto.createHash('sha256').update(`${log.level}|${log.module}|${log.message}|${log.path || ''}|${log.statusCode || ''}`).digest('hex').slice(0, 20);

function heuristic(log: AppLogEntry) {
  const critical = log.statusCode === 500 || /database|redis|timeout|refused|crash/i.test(`${log.message} ${log.details || ''}`);
  const category = /auth|otp|session/i.test(log.module) ? 'احراز هویت' : /db|database|booking/i.test(`${log.module} ${log.path || ''}`) ? 'داده و پایگاه‌داده' : /frontend|vite|react/i.test(`${log.module} ${log.details || ''}`) ? 'رابط کاربری' : 'عملکرد سرویس';
  return {
    severity: critical ? (log.statusCode === 500 ? 'critical' : 'high') : log.level === 'error' ? 'medium' : 'low',
    category,
    title: log.message.slice(0, 110),
    summary: `رخداد ${log.level} در ${log.module}${log.path ? ` روی ${log.path}` : ''} با کد پیگیری ${log.requestId} ثبت شده است.`,
    runbook: ['کد پیگیری و رخدادهای هم‌زمان را بررسی کنید.', 'آخرین تغییر مرتبط با مسیر یا ماژول را با این fingerprint مقایسه کنید.', 'پس از اصلاح پیشنهادی، lint، test و build را اجرا کنید.', 'در صورت تأیید نتیجه، تغییر را در شاخهٔ امن اعمال و امکان rollback را حفظ کنید.'],
  } as const;
}

export function ingestIncidents(logs: AppLogEntry[], kind: DeveloperScanRun['kind'] = 'manual'): DeveloperScanRun {
  const startedAt = now();
  const ids: string[] = [];
  for (const log of logs.filter((l) => l.level === 'error' || l.level === 'warn')) {
    const fingerprint = fingerprintFor(log);
    let incident = store.data.developerIncidents.find((item) => item.fingerprint === fingerprint && item.status !== 'resolved');
    if (!incident) {
      const h = heuristic(log);
      incident = { id: `inc-${crypto.randomUUID().slice(0, 8)}`, fingerprint, ...h, runbook: [...h.runbook], status: 'open', firstSeenAt: log.createdAt, lastSeenAt: log.createdAt, occurrenceCount: 1, requestIds: [log.requestId], logIds: [log.id], route: log.path, createdAt: startedAt, updatedAt: startedAt };
      store.data.developerIncidents.unshift(incident);
    } else {
      incident.lastSeenAt = log.createdAt;
      incident.occurrenceCount += 1;
      if (!incident.requestIds.includes(log.requestId)) incident.requestIds.unshift(log.requestId);
      if (!incident.logIds.includes(log.id)) incident.logIds.unshift(log.id);
      incident.updatedAt = startedAt;
    }
    if (incident) ids.push(incident.id);
  }
  const uniqueIds = [...new Set(ids)];
  const run: DeveloperScanRun = { id: `scan-${crypto.randomUUID().slice(0, 8)}`, kind, status: 'completed', startedAt, finishedAt: now(), inspectedLogs: logs.length, createdIncidentIds: uniqueIds, summary: `${uniqueIds.length} رخداد فعال از ${logs.length} لاگ بررسی شد.` };
  store.data.developerScanRuns.unshift(run);
  store.data.developerScanRuns = store.data.developerScanRuns.slice(0, 100);
  store.save();
  return run;
}

async function pickModel() {
  const available = new Set((await listLLMModels()).data.map((m) => m.id));
  return MODEL_CANDIDATES.find((id) => available.has(id));
}

export async function analyseIncident(incident: DeveloperIncident, logs: AppLogEntry[]): Promise<{ incident: DeveloperIncident; proposal: DeveloperFixProposal }> {
  const evidence = logs.filter((l) => incident.logIds.includes(l.id)).slice(0, 20).map((l) => ({ id: l.id, level: l.level, module: l.module, message: l.message, path: l.path, details: l.details, statusCode: l.statusCode, requestId: l.requestId }));
  let diagnosis = incident.summary;
  let rationale = 'پیشنهاد اولیه بر اساس runbook و شواهد لاگ ساخته شد.';
  let files: { path: string; diff: string }[] = [{ path: incident.route || 'server/routes.ts', diff: '# پیشنهاد نیازمند بررسی انسانی\n# ابتدا علت دقیق را از شواهد لاگ و تست‌ها تأیید کنید.' }];
  let confidence = 0.42;
  const model = await pickModel().catch(() => undefined);
  if (model) {
    const result = await invokeLLM({
      model,
      reasoning: { effort: 'medium' },
      max_completion_tokens: 1800,
      messages: [
        { role: 'system', content: 'تو دستیار ارشد نگهداری نرم‌افزار آراسته هستی. فقط JSON معتبر بده. هرگز ادعا نکن کدی را اعمال کرده‌ای. diff پیشنهادی باید محافظه‌کارانه و قابل بازبینی باشد.' },
        { role: 'user', content: JSON.stringify({ incident, evidence }) },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'developer_analysis', strict: true, schema: { type: 'object', properties: { diagnosis: { type: 'string' }, rationale: { type: 'string' }, confidence: { type: 'number' }, runbook: { type: 'array', items: { type: 'string' } }, files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, diff: { type: 'string' } }, required: ['path', 'diff'], additionalProperties: false } } }, required: ['diagnosis', 'rationale', 'confidence', 'runbook', 'files'], additionalProperties: false } } },
    });
    const parsed = JSON.parse(result.choices[0]?.message.content || '{}') as { diagnosis?: string; rationale?: string; confidence?: number; runbook?: string[]; files?: { path: string; diff: string }[] };
    diagnosis = parsed.diagnosis || diagnosis;
    rationale = parsed.rationale || rationale;
    confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || confidence));
    if (parsed.runbook?.length) incident.runbook = parsed.runbook.slice(0, 8);
    if (parsed.files?.length) files = parsed.files.slice(0, 8);
  }
  incident.status = 'proposed'; incident.diagnosis = diagnosis; incident.confidence = confidence; incident.updatedAt = now();
  const proposal: DeveloperFixProposal = { id: `fix-${crypto.randomUUID().slice(0, 8)}`, incidentId: incident.id, status: 'awaiting_approval', rationale, files, testPlan: ['npm run lint', 'npm test', 'npm run build', 'git diff --check'], createdAt: now(), updatedAt: now() };
  store.data.developerFixProposals.unshift(proposal); store.save();
  return { incident, proposal };
}

export function scheduleNightlyScan(runScan: () => void) {
  const tick = () => { const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tehran', hour: '2-digit', hour12: false }).format(new Date())); if (hour === 2) runScan(); };
  const timer = setInterval(tick, 60 * 60 * 1000); timer.unref?.();
}

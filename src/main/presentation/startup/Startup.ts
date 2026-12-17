import type { IJobNotices, JobNotice } from '../../application/abstractions/IJobNotices.ts';
import type { JobEnd } from '../../application/abstractions/IJobs.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { IStartupTimeline } from '../../application/abstractions/IStartupTimeline.ts';
import type { IWindow } from '../../application/abstractions/IWindow.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { SyncAppointmentsCommand } from '../../application/goals/commands/SyncAppointments.ts';
import { FinishPracticeCommand } from '../../application/practice/commands/FinishPractice.ts';
import type { JobWorker } from '../jobs/JobWorker.ts';
import type { KidGate } from './KidGate.ts';

export type MigrationSummary = { from: number; to: number; ran: string[]; failed?: { error: string } };

export type StartupHousekeeping = {
  dataFolderMissing(): boolean;
  kidFolderNames(): Promise<string[]>;
  rememberKids(ids: string[]): void;
  migrate(): Promise<MigrationSummary>;
  makeHome(): Promise<unknown>;
  loadSettings(): Promise<unknown>;
  applyTheme(): void;
  installSkills(root: string): Promise<{ rewritten: boolean }>;
  listKids(): Promise<string[]>;
  removeLeftoverTemp(kidId: string): Promise<unknown>;
  toJournal(kidId: string): Promise<unknown>;
  setPathReady(pathReady: Promise<unknown>): void;
  checkClaude(): Promise<unknown>;
  startUpdates(): void;
};

export type StartupDeps = {
  app: Mediator;
  kidGate: KidGate;
  jobs: Pick<JobWorker, 'resumeJobs' | 'approveWaiting'>;
  window: IWindow & IJobNotices & { openWindow(): void };
  jobNotice: (end: JobEnd) => JobNotice;
  housekeeping: StartupHousekeeping;
  timeline: IStartupTimeline;
  logger: ILogger;
};

const RECOVERED_KINDS = ['ibis', 'alone'] as const;

export class Startup {
  readonly #deps: StartupDeps;

  constructor(deps: StartupDeps) {
    this.#deps = deps;
  }

  // Why this order: only what the first page reads runs before the window (migrations first, then settings for the
  // theme, the skill store check is cheap when nothing changed); the kids, the Claude check and jobs follow behind it.
  async run(root: string, pathReady: Promise<unknown>): Promise<void> {
    const { housekeeping: house, logger, timeline } = this.#deps;
    house.setPathReady(pathReady);
    // Why: the chosen data folder is missing; touch no files, so no empty folder is created in its place.
    if (house.dataFolderMissing()) {
      logger.warn('startup', 'dataFolder.missing');
      return this.#openWindow();
    }
    // Why before the migrations: their messages may name a kid folder whose id the redactor cannot recognise alone.
    house.rememberKids(await house.kidFolderNames());
    // Why: migrate before anything reads the data folder; a failed migration must never stop the app.
    const report = await this.#timed('migrations', () => house.migrate().catch(this.#logFailure('migrations')));
    this.#logMigrations(report);
    await house.makeHome();
    await this.#timed('settings', () => house.loadSettings());
    house.applyTheme();
    const skills = await this.#timed('skills', () => house.installSkills(root).catch(this.#warnFailure('skills')));
    if (skills) timeline.mark(skills.rewritten ? 'skills.installed' : 'skills.unchanged');
    const kidsPrepared = this.#prepareKids();
    this.#openWindow();
    void this.#checkClaude(pathReady).catch(this.#warnFailure('claudeCheck'));
    house.startUpdates();
    void Promise.all([kidsPrepared, pathReady]).then(() => this.#resumeJobs(), this.#warnFailure('resumeJobs'));
  }

  #openWindow(): void {
    this.#deps.window.openWindow();
    this.#deps.timeline.mark('window.created');
  }

  #prepareKids(): Promise<void> {
    const { housekeeping: house, kidGate } = this.#deps;
    const kidIds = house.listKids().then((ids) => {
      house.rememberKids(ids);
      return ids;
    });
    return this.#timed('kids', () => kidGate.prepareAll(kidIds, (kidId) => this.#prepareKid(kidId)));
  }

  async #prepareKid(kidId: string): Promise<void> {
    const { app, housekeeping: house } = this.#deps;
    await house.removeLeftoverTemp(kidId).catch(this.#warnFailure('removeLeftoverTemp', kidId));
    await app.send(SyncAppointmentsCommand, { kidId }).catch(this.#logFailure('syncAppointments', kidId));
    for (const kind of RECOVERED_KINDS) {
      await app
        .send(FinishPracticeCommand, { kidId, kind, recovered: true })
        .catch(this.#logFailure(`recoverPractice.${kind}`, kidId));
    }
    await house.toJournal(kidId).catch(this.#warnFailure('toJournal', kidId));
  }

  async #checkClaude(pathReady: Promise<unknown>): Promise<void> {
    await pathReady;
    await this.#timed('claudeCheck', async () => {
      await this.#deps.housekeeping.checkClaude().catch(this.#warnFailure('claudeCheck'));
    });
  }

  #resumeJobs(): void {
    const { jobs, window, jobNotice, logger } = this.#deps;
    jobs
      .resumeJobs((kidId, jobId, end) => {
        window.news('inbox');
        if (end) window.jobEnded({ ...end, kidId, jobId }, jobNotice(end));
      })
      .then((resumed) => resumed && logger.info('jobs', 'jobs.resumed', { count: resumed }))
      .catch(this.#warnFailure('resumeJobs'));
    jobs.approveWaiting(() => window.news('inbox')).catch(this.#warnFailure('approveWaiting'));
  }

  async #timed<T>(step: string, work: () => Promise<T>): Promise<T> {
    const started = performance.now();
    try {
      return await work();
    } finally {
      this.#deps.timeline.mark('startup.step', { step, durationMs: Math.round(performance.now() - started) });
    }
  }

  #logMigrations(report: MigrationSummary | null): void {
    if (!report) return;
    const fields = { from: report.from, to: report.to, ran: report.ran.length };
    if (report.failed)
      this.#deps.logger.error('migrations', 'migrations.failed', { ...fields, reason: report.failed.error });
    else if (report.ran.length) this.#deps.logger.info('migrations', 'migrations.done', fields);
  }

  #warnFailure(step: string, kidId?: string) {
    return (e: unknown): null => {
      this.#deps.logger.warn('startup', 'startup.step.failed', { step, kid: kidId }, e);
      return null;
    };
  }

  #logFailure(step: string, kidId?: string) {
    return (e: unknown): null => {
      this.#deps.logger.error('startup', 'startup.step.failed', { step, kid: kidId }, e);
      return null;
    };
  }
}

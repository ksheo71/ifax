import type { FaxJob } from "./fax/types";

const globalForStore = globalThis as unknown as { __faxJobs?: Map<string, FaxJob> };
const jobs: Map<string, FaxJob> = globalForStore.__faxJobs ?? new Map();
globalForStore.__faxJobs = jobs;

export function createJob(job: FaxJob): void {
  jobs.set(job.jobId, job);
}

export function getJob(jobId: string): FaxJob | undefined {
  return jobs.get(jobId);
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<FaxJob, "status" | "reason">>
): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  jobs.set(jobId, { ...existing, ...patch });
}

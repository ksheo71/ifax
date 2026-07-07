import type { DeliveryJob } from "./fax/types";

const globalForStore = globalThis as unknown as { __faxJobs?: Map<string, DeliveryJob> };
const jobs: Map<string, DeliveryJob> = globalForStore.__faxJobs ?? new Map();
globalForStore.__faxJobs = jobs;

export function createJob(job: DeliveryJob): void {
  jobs.set(job.jobId, job);
}

export function getJob(jobId: string): DeliveryJob | undefined {
  return jobs.get(jobId);
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<DeliveryJob, "status" | "reason">>
): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  jobs.set(jobId, { ...existing, ...patch });
}

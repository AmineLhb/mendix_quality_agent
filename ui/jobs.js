// Runs a scan as a background "job" so the UI can stream progress via SSE
// instead of blocking the HTTP request for however long mx check takes.
import { randomUUID } from "node:crypto";

const jobs = new Map();

// id can be supplied by the caller (server.js pre-generates one so it can
// record "this project is scanning under job X" in its own lock map before
// the job actually starts running - see project history for why that
// ordering matters for reconnecting after a page reload).
export function startJob(taskFn, id = randomUUID()) {
  const job = { lines: [], done: false, error: null, result: null, listeners: new Set() };
  jobs.set(id, job);

  const log = (text) => {
    job.lines.push(text);
    for (const listener of job.listeners) listener(text);
  };

  Promise.resolve()
    .then(() => taskFn(log))
    .then((result) => {
      job.result = result;
      job.done = true;
      job.finishedAt = Date.now();
      for (const listener of job.listeners) listener(null);
    })
    .catch((err) => {
      job.error = err.message;
      log(`\nERROR: ${err.message}\n`);
      job.done = true;
      job.finishedAt = Date.now();
      for (const listener of job.listeners) listener(null);
    });

  return id;
}

export function getJob(id) {
  return jobs.get(id);
}

export function pruneOldJobs(maxAgeMs = 30 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  for (const [id, job] of jobs) {
    if (job.done && (job.finishedAt ?? Date.now()) < cutoff) jobs.delete(id);
  }
}

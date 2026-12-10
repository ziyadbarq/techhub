import { AsyncLocalStorage } from "node:async_hooks";

type PostCommitTask = () => Promise<void>;

const postCommitStore = new AsyncLocalStorage<PostCommitTask[]>();

/**
 * Runs an async operation (such as a Prisma interactive transaction) with a
 * post-commit hook queue. Any tasks scheduled via `schedulePostCommit` only
 * execute AFTER `fn` resolves (i.e. after the transaction commits). If `fn`
 * throws/rolls back, queued tasks are discarded.
 */
export async function runWithPostCommit<T>(fn: () => Promise<T>): Promise<T> {
  const existing = postCommitStore.getStore();
  if (existing) {
    // Already inside an outer post-commit scope; let the outermost scope flush.
    return fn();
  }

  const queue: PostCommitTask[] = [];
  const result = await postCommitStore.run(queue, fn);

  for (const task of queue) {
    try {
      await task();
    } catch {
      // Individual post-commit tasks are responsible for logging their own errors.
    }
  }
  return result;
}

/**
 * Schedules a side effect (e.g. outbound email) to run after the enclosing
 * transaction commits. Passes `deferred = true` when queued post-commit (so
 * callers use a fresh DB client instead of the closed `tx`), or `deferred = false`
 * when executed immediately outside `runWithPostCommit`.
 */
export async function schedulePostCommit(
  task: (deferred: boolean) => Promise<void>,
): Promise<void> {
  const queue = postCommitStore.getStore();
  if (queue) {
    queue.push(() => task(true));
    return;
  }
  await task(false);
}

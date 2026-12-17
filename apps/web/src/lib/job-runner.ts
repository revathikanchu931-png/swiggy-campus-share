export interface JobRunner {
  schedule(name: string, expression: string, job: () => Promise<void>): void;
  stop(): void;
}

interface ScheduledJob {
  name: string;
  intervalMinutes: number;
  job: () => Promise<void>;
  lastRunMinute: number | null;
  running: boolean;
  timer: ReturnType<typeof setInterval>;
}

function minuteInterval(expression: string): number {
  const match = /^(?:\*|\*\/(\d+)) \* \* \* \*$/.exec(expression);
  const interval = match?.[1] ? Number(match[1]) : 1;
  if (!match || !Number.isSafeInteger(interval) || interval < 1 || interval > 60) {
    throw new Error(`Unsupported job schedule: ${expression}`);
  }
  return interval;
}

export class InProcessJobRunner implements JobRunner {
  private readonly tasks: ScheduledJob[] = [];

  schedule(name: string, expression: string, job: () => Promise<void>): void {
    const task: ScheduledJob = {
      name,
      intervalMinutes: minuteInterval(expression),
      job,
      lastRunMinute: null,
      running: false,
      timer: setInterval(() => {
        const now = new Date();
        const minute = Math.floor(now.getTime() / 60_000);
        if (now.getUTCMinutes() % task.intervalMinutes !== 0 || now.getUTCSeconds() >= 15 || task.lastRunMinute === minute || task.running) return;
        task.lastRunMinute = minute;
        task.running = true;
        void task.job().catch((error: unknown) => {
          console.error(JSON.stringify({ event: "job.error", job: task.name, message: error instanceof Error ? error.message : "Unknown error" }));
        }).finally(() => { task.running = false; });
      }, 5_000),
    };
    task.timer.unref?.();
    this.tasks.push(task);
  }

  stop(): void {
    for (const task of this.tasks) clearInterval(task.timer);
    this.tasks.length = 0;
  }
}


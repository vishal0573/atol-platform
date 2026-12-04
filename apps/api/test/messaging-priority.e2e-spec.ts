import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../src/common/queue/queue.module';
import { FIRST_WAVE_PRIORITY, TAIL_PRIORITY } from '../src/modules/messaging/messaging.types';

/**
 * D-LT-9 on real Redis + BullMQ: with the global limiter in place, a new requirement's first wave (priority 1) is sent
 * before the backlog of an older fan-out (priority 10), however deep that backlog is.
 */
describe('Messaging queue priority (e2e)', () => {
  const prefix = `atol-prio-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
  const queue = new Queue('messaging', { connection: bullConnection(url), prefix });
  let worker: Worker | undefined;

  afterAll(async () => {
    await worker?.close();
    await queue.obliterate({ force: true }).catch(() => undefined);
    await queue.close();
  });

  it('sends the first wave of a new requirement ahead of an older 80-message tail, under the rate limit', async () => {
    const sent: string[] = [];
    await queue.addBulk(
      Array.from({ length: 80 }, (_, i) => ({
        name: 'send',
        data: { id: `old-${i}` },
        opts: { priority: TAIL_PRIORITY },
      })),
    );
    await queue.addBulk(
      Array.from({ length: 5 }, (_, i) => ({
        name: 'send',
        data: { id: `new-${i}` },
        opts: { priority: FIRST_WAVE_PRIORITY },
      })),
    );
    const done = new Promise<void>((resolve) => {
      worker = new Worker(
        'messaging',
        (job) => {
          sent.push((job.data as { id: string }).id);
          if (sent.length === 85) resolve();
          return Promise.resolve();
        },
        {
          connection: bullConnection(url),
          prefix,
          concurrency: 5,
          limiter: { max: 70, duration: 1000 }, // the production limiter stays on
        },
      );
    });
    await done;
    const firstWavePositions = sent
      .map((id, i) => (id.startsWith('new-') ? i : -1))
      .filter((i) => i >= 0);
    expect(firstWavePositions).toHaveLength(5);
    // only jobs already picked up when the first wave arrived (<= concurrency) may go before it
    expect(Math.max(...firstWavePositions)).toBeLessThan(5 + 5);
  });
});

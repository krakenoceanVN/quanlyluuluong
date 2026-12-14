import { TrackersService } from './trackers.service';
import { BusinessConflictException } from '../common/app.exceptions';

describe('TrackersService list', () => {
  it('returns the bound (non-deleted) links of each tracker, disabled ones included', async () => {
    const findMany = jest.fn(async () => [
      {
        id: 't1',
        name: '11-02-01-b',
        description: '',
        code: '<script></script>',
        createdAt: new Date(0),
        updatedAt: new Date(0),
        links: [
          { link: { id: 'l2', name: 'bz-01-tb', shortCode: 'senivecp', status: false } },
          { link: { id: 'l1', name: '11-02-01', shortCode: 'ue4f6aag', status: true } },
        ],
      },
    ]);
    const prisma = {
      tracker: { findMany, count: jest.fn(async () => 1) },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const svc = new TrackersService(prisma as never, {} as never, {} as never);
    const res = (await svc.list(1, 10)) as unknown as {
      items: { usageCount: number; links: { name: string; status: boolean }[] }[];
    };
    expect(res.items[0].usageCount).toBe(2);
    expect(res.items[0].links.map((l) => [l.name, l.status])).toEqual([
      ['11-02-01', true],
      ['bz-01-tb', false],
    ]);
    const args = (findMany.mock.calls[0] as unknown[])[0] as {
      include: { links: { where: unknown } };
    };
    expect(args.include.links.where).toEqual({ link: { deletedAt: null } });
  });
});

describe('TrackersService delete constraint', () => {
  const audit = { log: jest.fn() };
  const flow = { invalidateLinkConfig: jest.fn() };

  it('throws 409 when the tracker is still used by a link', async () => {
    const prisma = {
      tracker: { findFirst: jest.fn(async () => ({ id: 't1', name: 'tk' })), update: jest.fn() },
      linkTracker: { count: jest.fn(async () => 2) },
    };
    const svc = new TrackersService(prisma as never, audit as never, flow as never);
    await expect(svc.remove('t1', 'u1')).rejects.toBeInstanceOf(BusinessConflictException);
    expect(prisma.tracker.update).not.toHaveBeenCalled();
  });

  it('soft-deletes when unused', async () => {
    const prisma = {
      tracker: {
        findFirst: jest.fn(async () => ({ id: 't1', name: 'tk' })),
        update: jest.fn(async () => ({ id: 't1' })),
      },
      linkTracker: { count: jest.fn(async () => 0) },
    };
    const svc = new TrackersService(prisma as never, audit as never, flow as never);
    await expect(svc.remove('t1', 'u1')).resolves.toEqual({ id: 't1' });
    expect(prisma.tracker.update).toHaveBeenCalledWith({
      where: { id: 't1' },
      data: { deletedAt: expect.any(Date) },
    });
  });
});

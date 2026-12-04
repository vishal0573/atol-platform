import { S6_GRANTS } from '../../../prisma/seed-s6';

/** Doc 03 s4.4: announce.send is granted to the administrator (D-86); the idempotent seed at deploy applies it. */
describe('S6 seed grants', () => {
  it('gives the administrator announce.send', () => {
    expect(S6_GRANTS['ADMIN']).toContain('announce.send');
  });
});

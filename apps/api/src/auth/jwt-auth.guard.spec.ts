import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

function ctx(method: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ method }) }),
  } as unknown as ExecutionContext;
}

const user = (role: string) => ({ userId: 'u1', username: 'x', role });

describe('JwtAuthGuard.handleRequest (VIEWER = read-only)', () => {
  const guard = new JwtAuthGuard();

  it.each(['GET', 'HEAD', 'OPTIONS'])('lets a VIEWER through on %s', (m) => {
    expect(guard.handleRequest(null, user('VIEWER'), null, ctx(m))).toEqual(user('VIEWER'));
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('rejects a VIEWER on %s with 403', (m) => {
    expect(() => guard.handleRequest(null, user('VIEWER'), null, ctx(m))).toThrow(
      ForbiddenException,
    );
  });

  it.each(['ADMIN', 'OPERATOR'])('does not restrict %s writes', (role) => {
    expect(guard.handleRequest(null, user(role), null, ctx('DELETE'))).toEqual(user(role));
  });

  it('still rejects a missing/invalid token with 401', () => {
    expect(() => guard.handleRequest(null, false, null, ctx('GET'))).toThrow(UnauthorizedException);
  });
});

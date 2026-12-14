import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { AuthUser } from '../common/decorators/current-user.decorator';

/** Phương thức HTTP chỉ đọc — tài khoản VIEWER chỉ được dùng những phương thức này. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /**
   * Sau khi xác thực JWT: tài khoản VIEWER (只读) bị chặn mọi request ghi
   * (POST/PUT/PATCH/DELETE) trên mọi controller dùng guard này — chặn ở server,
   * không chỉ ẩn nút ở giao diện.
   */
  handleRequest<TUser = AuthUser>(
    err: unknown,
    user: TUser,
    info: unknown,
    context: ExecutionContext,
    status?: unknown,
  ): TUser {
    const u = super.handleRequest(err, user, info, context, status) as TUser;
    const method = String(context.switchToHttp().getRequest()?.method ?? '').toUpperCase();
    if ((u as unknown as AuthUser)?.role === 'VIEWER' && !READ_METHODS.has(method)) {
      throw new ForbiddenException('只读账号无权执行此操作');
    }
    return u;
  }
}

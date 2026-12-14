-- Read-only role: can view everything, every write request is rejected by JwtAuthGuard.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'VIEWER';

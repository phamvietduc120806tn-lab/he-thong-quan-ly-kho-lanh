import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';
import { UserRole } from '@coldchain/shared';

const JWT_SECRET = process.env.JWT_SECRET || 'super_coldchain_secret_jwt_key_2026_at_least_32_chars';
const JWT_EXPIRES_IN = '24h';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function generateToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Yêu cầu Bearer token để xác thực.',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      fullName: decoded.fullName,
      role: decoded.role,
    };
    next();
  } catch (err: any) {
    res.status(401).json({
      success: false,
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Token không hợp lệ hoặc đã hết hạn.',
      timestamp: new Date().toISOString(),
    });
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Chưa đăng nhập.',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        statusCode: 403,
        error: 'Forbidden',
        message: `Quyền truy cập bị từ chối. Vai trò '${req.user.role}' không được phép thực hiện hành động này. Yêu cầu: [${allowedRoles.join(', ')}]`,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  };
}

const jwt = require('jsonwebtoken');

function requireAuth(jwtSecret) {
  return function authenticate(req, res, next) {
    const authorization = req.get('authorization') || '';
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Token autentikasi diperlukan.' });
    }
    try {
      req.user = jwt.verify(token, jwtSecret);
      return next();
    } catch {
      return res.status(401).json({ error: 'Token tidak valid atau sudah kedaluwarsa.' });
    }
  };
}

function requireRole(...allowedRoles) {
  return function authorize(req, res, next) {
    const role = String(req.user?.role || '').toLowerCase();
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ error: 'Anda tidak memiliki akses untuk tindakan ini.' });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };

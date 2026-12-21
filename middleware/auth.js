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

module.exports = { requireAuth };

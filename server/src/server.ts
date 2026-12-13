import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3001;
const clientDistPath = path.resolve('../client/dist');

// Browsers keep to the secure address, and other sites cannot frame this one or slip their own scripts in.
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  });
  if (process.env.NODE_ENV === 'production') {
    res.set('Strict-Transport-Security', 'max-age=31536000');
  }
  next();
});

app.use(express.static(clientDistPath));

// The Kanban demo persists ticket changes in browser localStorage,
// so the production server only needs to serve the React application.
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

// The last stop for every error. Express would otherwise show its stack trace and file paths to the visitor.
app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
  console.error('Request failed:', err.message);
  if (res.headersSent) return next(err);
  const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).type('text').send('Could not open this page.');
});

const listenAddress = process.env.HOST ? { port: PORT, host: process.env.HOST } : PORT;
app.listen(listenAddress, () => {
  console.log(`Server is listening on port ${PORT}`);
});

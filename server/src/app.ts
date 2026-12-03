import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

// Resolved from this file (server/dist/app.js), so the server finds the React
// build no matter which folder it is started from.
export const defaultClientDistPath = fileURLToPath(new URL('../../client/dist', import.meta.url));

export const createApp = (clientDistPath: string = defaultClientDistPath) => {
  const app = express();

  app.use(express.static(clientDistPath));

  // The Kanban demo persists ticket changes in browser localStorage, so there
  // is no backend API. Answer API calls with a real 404 instead of the HTML shell.
  app.use('/api', (_req, res) => {
    res.status(404).json({ message: 'Not found' });
  });

  app.get('/{*splat}', (req, res) => {
    // A request for a file that is not in the build (for example an old hashed
    // bundle after a redeploy) must 404. Sending index.html with a 200 makes the
    // browser try to run HTML as JavaScript and the page goes blank.
    if (path.extname(req.path)) {
      res.status(404).type('text/plain').send('Not found');
      return;
    }

    res.sendFile(path.join(clientDistPath, 'index.html'));
  });

  return app;
};

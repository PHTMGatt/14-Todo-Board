import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { createApp } from './app.js';

const PORT = process.env.PORT || 3001;

createApp().listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});

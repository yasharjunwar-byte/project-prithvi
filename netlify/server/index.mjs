import createApp from '../../app.js';
import { useDatabase } from './database.mjs';
import { uploadStore } from './uploads.mjs';

export default createApp({ apiMiddleware: useDatabase, uploadStore });

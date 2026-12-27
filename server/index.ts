import {Hono} from 'hono';
import {API_BASE_PATH} from '../shared/schemas/api';
import type {AppEnv} from './env';
import {handleUnexpectedError, jsonError} from './errors';
import {requestContext} from './middleware/requestContext';
import {v1Routes} from './routes/v1';

export function createApiApp() {
  const app = new Hono<AppEnv>();

  app.use('*', requestContext());
  app.route(API_BASE_PATH, v1Routes);

  app.notFound((c) => jsonError(c, 404, 'NOT_FOUND', 'נתיב ה־API המבוקש לא נמצא.'));
  app.onError((err, c) => handleUnexpectedError(c, err));

  return app;
}

export const apiApp = createApiApp();

export default apiApp;

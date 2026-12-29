import {Hono} from 'hono';
import {csrfProtection} from '../auth/csrf';
import type {AppEnv} from '../env';
import {requireAuth} from '../middleware/auth';
import {protectedAuthRoutes, publicAuthRoutes} from './authRoutes';
import {equipmentRoutes} from './equipmentRoutes';
import {inspectionRoutes} from './inspectionRoutes';
import {maintenanceRoutes} from './maintenanceRoutes';
import {operationsRoutes} from './operationsRoutes';

export const v1Routes = new Hono<AppEnv>();

// Public routes (health check and Clerk session exchange/logout)
v1Routes.route('/', publicAuthRoutes);

// Deny-by-default authentication guard for every route below, followed by session-bound CSRF validation
v1Routes.use('/*', requireAuth());
v1Routes.use('/*', csrfProtection());

// Protected domain sub-routers
v1Routes.route('/', protectedAuthRoutes);
v1Routes.route('/', equipmentRoutes);
v1Routes.route('/', maintenanceRoutes);
v1Routes.route('/', inspectionRoutes);
v1Routes.route('/', operationsRoutes);

import express from 'express';
import {
  getAdminDashboardOverview,
  getPartnerDashboard,
} from '../controllers/adminController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/dashboard', optionalAuth, getAdminDashboardOverview);
router.get('/partner/:restaurantId', optionalAuth, getPartnerDashboard);

export default router;

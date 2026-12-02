import express from 'express';
import {
  createOrder,
  getMyOrders,
  getOrderById,
  getOrderTracking,
  streamOrderTracking,
  demoAdvanceOrder,
  cancelOrder,
  updateOrderStatus,
  updateRiderLocation,
  recalculateOrderRoute,
  computeRouteProxy,
} from '../controllers/orderController.js';
import { protect, optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

// Retrieve orders (user's orders if logged in, or recent orders)
router.get('/', optionalAuth, getMyOrders);

// Create a new order (COD or Online)
router.post('/', optionalAuth, createOrder);

// User's order history
router.get('/my-orders', optionalAuth, getMyOrders);

// Server-side Google Routes API computation proxy
router.post('/routes/compute', optionalAuth, computeRouteProxy);

// Real-time SSE tracking stream
router.get('/:id/tracking/stream', optionalAuth, streamOrderTracking);

// Live order tracking telemetry & road route endpoint
router.get('/:id/tracking', optionalAuth, getOrderTracking);

// Authorized delivery partner GPS update endpoint
router.post('/:id/rider-location', optionalAuth, updateRiderLocation);

// Recalculate or retry road-based route
router.post('/:id/route/recalculate', optionalAuth, recalculateOrderRoute);

// Fast-forward or reset demo order simulation
router.post('/:id/demo-advance', optionalAuth, demoAdvanceOrder);

// Single order details
router.get('/:id', optionalAuth, getOrderById);

// Cancel order
router.post('/:id/cancel', protect, cancelOrder);

// Update order status (Partner / Admin dashboard)
router.patch('/:id/status', optionalAuth, updateOrderStatus);

export default router;

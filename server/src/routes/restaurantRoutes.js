import express from 'express';
import {
  getRestaurants,
  getRestaurantDetails,
  seedRestaurants,
  toggleRestaurantAvailability,
  addRestaurantMenuItem,
  updateRestaurantMenuItem,
  deleteRestaurantMenuItem,
} from '../controllers/restaurantController.js';

const router = express.Router();

router.get('/', getRestaurants);
router.get('/:id', getRestaurantDetails);
router.post('/seed', seedRestaurants);
router.patch('/:id/availability', toggleRestaurantAvailability);
router.post('/:id/menu', addRestaurantMenuItem);
router.put('/:id/menu/:itemId', updateRestaurantMenuItem);
router.delete('/:id/menu/:itemId', deleteRestaurantMenuItem);

export default router;

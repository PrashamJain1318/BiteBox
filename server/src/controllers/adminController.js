import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { Coupon, INITIAL_SAMPLE_COUPONS } from '../models/Coupon.js';
import { SUPPORTED_CITIES } from '../models/City.js';
import { ALL_CITIES_RESTAURANTS } from '../data/multiCityRestaurants.js';
import { fallbackOrders } from './orderController.js';

const isDbConnected = () => mongoose.connection.readyState === 1;

/**
 * @desc    Admin platform overview metrics computed from real orders, users, restaurants & coupons
 * @route   GET /api/v1/admin/dashboard
 * @access  Admin / Dev Dashboard
 */
export const getAdminDashboardOverview = async (req, res) => {
  try {
    let orders = [];
    let users = [];
    let coupons = [];

    if (isDbConnected()) {
      orders = await Order.find().sort({ createdAt: -1 }).lean();
      users = await User.find().select('name email role provider isVerified createdAt').sort({ createdAt: -1 }).lean();
      coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    } else {
      orders = [...fallbackOrders];
      users = (global.__bitebox_mock_users || []).map((u) => ({
        _id: u.id || u._id,
        name: u.name,
        email: u.email,
        role: u.role || 'user',
        provider: u.provider || 'local',
        isVerified: Boolean(u.isVerified),
        createdAt: u.createdAt || new Date(),
      }));
      coupons = INITIAL_SAMPLE_COUPONS;
    }

    const activeRestaurantsList = ALL_CITIES_RESTAURANTS.filter((r) => r.isAvailable !== false);
    const totalOrders = orders.length;
    const totalRevenue = orders
      .filter((o) => o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + (Number(o.pricing?.grandTotal) || Number(o.totalAmount) || 0), 0);

    // Real status distribution
    const statusMap = {
      placed: 0,
      confirmed: 0,
      preparing: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };
    orders.forEach((o) => {
      const st = o.orderStatus || 'placed';
      if (statusMap[st] !== undefined) {
        statusMap[st] += 1;
      }
    });

    const statusDistribution = Object.entries(statusMap)
      .filter(([, count]) => count > 0)
      .map(([status, count]) => ({
        name: status.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
        status,
        value: count,
      }));

    // Order trends grouped by date (actual dates from placed orders)
    const trendsByDate = {};
    orders.forEach((o) => {
      const d = new Date(o.placedAt || o.createdAt || Date.now());
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      if (!trendsByDate[label]) {
        trendsByDate[label] = { date: label, orders: 0, revenue: 0 };
      }
      trendsByDate[label].orders += 1;
      if (o.orderStatus !== 'cancelled') {
        trendsByDate[label].revenue += Number(o.pricing?.grandTotal) || 0;
      }
    });
    const orderTrends = Object.values(trendsByDate).reverse();

    // Revenue & orders by restaurant from real orders
    const restaurantPerfMap = {};
    orders.forEach((o) => {
      const rName = o.items?.[0]?.restaurantName || 'BiteBox Partner Kitchen';
      if (!restaurantPerfMap[rName]) {
        restaurantPerfMap[rName] = { name: rName, orders: 0, revenue: 0 };
      }
      restaurantPerfMap[rName].orders += 1;
      if (o.orderStatus !== 'cancelled') {
        restaurantPerfMap[rName].revenue += Number(o.pricing?.grandTotal) || 0;
      }
    });

    const topRestaurants = Object.values(restaurantPerfMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    return res.status(200).json({
      success: true,
      isDbConnected: isDbConnected(),
      overview: {
        totalOrders,
        totalRevenue: Math.round(totalRevenue),
        activeRestaurants: activeRestaurantsList.length,
        totalRestaurants: ALL_CITIES_RESTAURANTS.length,
        registeredUsers: users.length,
        supportedCitiesCount: SUPPORTED_CITIES.length,
      },
      orderTrends,
      statusDistribution,
      topRestaurants,
      recentOrders: orders.slice(0, 25),
      restaurants: ALL_CITIES_RESTAURANTS.map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        citySlug: r.citySlug,
        cuisine: r.cuisine,
        rating: r.rating,
        deliveryTime: r.deliveryTime,
        startingPrice: r.startingPrice,
        isAvailable: r.isAvailable !== false,
        isPureVeg: Boolean(r.isPureVeg),
        menuCount: r.menu?.length || 0,
      })),
      users,
      cities: SUPPORTED_CITIES,
      coupons,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve admin dashboard metrics.',
      error: error.message,
    });
  }
};

/**
 * @desc    Restaurant Partner Dashboard live overview (orders, earnings, menu)
 * @route   GET /api/v1/admin/partner/:restaurantId
 * @access  Partner / Dev Dashboard
 */
export const getPartnerDashboard = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const restaurant = ALL_CITIES_RESTAURANTS.find(
      (r) => r.id === restaurantId || r.restaurantId === restaurantId
    );

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: `Restaurant '${restaurantId}' not found.`,
      });
    }

    let allOrders = [];
    if (isDbConnected()) {
      allOrders = await Order.find().sort({ createdAt: -1 }).lean();
    } else {
      allOrders = [...fallbackOrders];
    }

    // Filter real orders belonging to this restaurant (by restaurantName or item restaurantId)
    const restaurantOrders = allOrders.filter((o) =>
      o.items?.some(
        (item) =>
          item.restaurantId === restaurant.id ||
          item.restaurantId === restaurant.restaurantId ||
          (item.restaurantName &&
            item.restaurantName.toLowerCase() === restaurant.name.toLowerCase())
      )
    );

    const newOrders = restaurantOrders.filter((o) => o.orderStatus === 'placed').length;
    const preparingOrders = restaurantOrders.filter((o) =>
      ['confirmed', 'preparing', 'out_for_delivery'].includes(o.orderStatus)
    ).length;
    const deliveredOrders = restaurantOrders.filter((o) => o.orderStatus === 'delivered').length;
    const revenue = restaurantOrders
      .filter((o) => o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + (Number(o.pricing?.grandTotal) || 0), 0);

    return res.status(200).json({
      success: true,
      isDbConnected: isDbConnected(),
      restaurant: {
        ...restaurant,
        isAvailable: restaurant.isAvailable !== false,
      },
      stats: {
        newOrders,
        preparing: preparingOrders,
        delivered: deliveredOrders,
        revenue: Math.round(revenue),
        rating: restaurant.rating,
        totalRatings: restaurant.totalRatings,
      },
      orders: restaurantOrders,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve partner dashboard.',
      error: error.message,
    });
  }
};

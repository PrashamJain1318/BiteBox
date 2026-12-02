import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
      default: 1,
    },
    image: {
      type: String,
    },
    restaurantName: {
      type: String,
      default: 'BiteBox Partner Kitchen',
    },
    itemTotal: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const deliveryAddressSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Please provide delivery recipient name'],
    },
    recipientName: {
      type: String,
    },
    phone: {
      type: String,
      required: [true, 'Please provide delivery phone number'],
    },
    tag: {
      type: String,
      enum: ['Home', 'Work', 'College', 'Other'],
      default: 'Home',
    },
    label: {
      type: String,
      default: 'Home',
    },
    addressLine: {
      type: String,
      required: [true, 'Please provide address line'],
    },
    address: {
      type: String,
    },
    fullAddress: {
      type: String,
    },
    houseNumber: {
      type: String,
      default: '',
    },
    apartment: {
      type: String,
      default: '',
    },
    landmark: {
      type: String,
      default: '',
    },
    area: {
      type: String,
      required: [true, 'Please provide locality / area'],
    },
    city: {
      type: String,
      required: [true, 'Please provide city'],
    },
    state: {
      type: String,
      default: 'Maharashtra',
    },
    pincode: {
      type: String,
      required: [true, 'Please provide 6-digit postal code'],
    },
    placeId: {
      type: String,
      default: '',
    },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
  },
  { _id: false }
);

const pricingSchema = new mongoose.Schema(
  {
    itemTotal: {
      type: Number,
      required: true,
    },
    packagingCharges: {
      type: Number,
      default: 25,
    },
    deliveryFee: {
      type: Number,
      default: 40,
    },
    taxes: {
      type: Number,
      default: 0,
    },
    discount: {
      type: Number,
      default: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      index: true,
    },
    items: [orderItemSchema],
    deliveryAddress: deliveryAddressSchema,
    coupon: {
      code: { type: String },
      discountAmount: { type: Number, default: 0 },
      discountType: { type: String },
    },
    pricing: {
      type: pricingSchema,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ['upi_qr', 'upi_app', 'card', 'netbanking', 'cod'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded', 'unpaid'],
      default: 'pending',
      index: true,
    },
    orderStatus: {
      type: String,
      enum: ['placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'],
      default: 'placed',
      index: true,
    },
    razorpayOrderId: {
      type: String,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
    },
    razorpaySignature: {
      type: String,
    },
    failureReason: {
      type: String,
    },
    placedAt: {
      type: Date,
      default: Date.now,
    },
    paidAt: {
      type: Date,
    },
    deliveredAt: {
      type: Date,
    },
    // Delivery Partner, Road Routing & Live/Simulated Tracking Fields
    deliveryPartner: {
      id: { type: String },
      name: { type: String },
      phone: { type: String },
      vehicle: { type: String },
      rating: { type: Number },
      completedDeliveries: { type: Number },
    },
    deliveryPartnerAssignedAt: {
      type: Date,
    },
    estimatedDeliveryAt: {
      type: Date,
    },
    deliveryCompletedAt: {
      type: Date,
    },
    assignmentDurationSeconds: {
      type: Number,
      default: 18,
    },
    prepDurationSeconds: {
      type: Number,
      default: 180,
    },
    totalDeliveryDurationSeconds: {
      type: Number,
      default: 0,
    },
    trackingMode: {
      type: String,
      enum: ['simulated', 'live_gps'],
      default: 'simulated',
    },
    demoSimulation: {
      type: Boolean,
      default: true,
    },
    liveRiderLocation: {
      lat: { type: Number },
      lng: { type: Number },
      heading: { type: Number, default: 0 },
      speedKmh: { type: Number, default: 0 },
      accuracyMeters: { type: Number },
      updatedAt: { type: Date },
    },
    activeRoute: {
      status: {
        type: String,
        enum: ['ready', 'unavailable', 'pending'],
        default: 'pending',
      },
      source: {
        type: String,
        enum: ['google_routes_api', 'google_directions_js', 'unavailable'],
        default: 'unavailable',
      },
      error: {
        code: { type: String },
        message: { type: String },
      },
      encodedPolyline: { type: String, default: '' },
      waypoints: {
        type: [[Number]],
        default: [],
      },
      distanceMeters: { type: Number, default: 0 },
      durationSeconds: { type: Number, default: 0 },
      steps: [
        {
          index: { type: Number },
          instruction: { type: String },
          maneuver: { type: String },
          distanceMeters: { type: Number },
          durationSeconds: { type: Number },
          startLocation: {
            lat: { type: Number },
            lng: { type: Number },
          },
          endLocation: {
            lat: { type: Number },
            lng: { type: Number },
          },
          cumulativeDistanceStartMeters: { type: Number },
          cumulativeDistanceEndMeters: { type: Number },
        },
      ],
      restaurant: {
        name: { type: String, default: 'BiteBox Partner Kitchen' },
        lat: { type: Number },
        lng: { type: Number },
      },
      destination: {
        address: { type: String, default: 'Delivery Address' },
        lat: { type: Number },
        lng: { type: Number },
      },
      calculatedAt: { type: Date },
      lastRecalculatedAt: { type: Date },
      recalculationCount: { type: Number, default: 0 },
    },
    demoRoute: {
      restaurant: {
        name: { type: String, default: 'BiteBox Partner Kitchen' },
        lat: { type: Number },
        lng: { type: Number },
      },
      destination: {
        address: { type: String, default: 'Delivery Address' },
        lat: { type: Number },
        lng: { type: Number },
      },
      waypoints: {
        type: [[Number]],
        default: [],
      },
    },
  },
  {
    timestamps: true,
  }
);

export const Order = mongoose.model('Order', orderSchema);

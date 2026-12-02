require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');

// Import error handlers
const { errorHandler, notFound } = require('./utils/errorHandler');

const app = express();
const server = http.createServer(app);

/**
 * Byline IT Management System - Backend Server
 * Port: 5001
 * Environment: production/development
 */

// ============================================================
// 1. CORS Configuration
// ============================================================
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:5180',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
  'http://127.0.0.1:5180',
  'http://127.0.0.1:3000',
  'https://itmanagement.bylinelms.com',
];

// Add env-configured URLs
if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}
if (process.env.SCANNER_URL) {
  allowedOrigins.push(process.env.SCANNER_URL);
}

// In development, allow any localhost origin
const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    
    // In development, allow any localhost/127.0.0.1 origin
    if (process.env.NODE_ENV !== 'production') {
      if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        return callback(null, true);
      }
    }
    
    // Check against whitelist
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.log(`CORS blocked origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));

// ============================================================
// 2. Socket.io Configuration (with same CORS)
// ============================================================
const io = new Server(server, {
  cors: corsOptions,
  transports: ['websocket', 'polling'],
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);
  
  // Join user-specific room
  socket.on('join:user', (userId) => {
    socket.join(`user:${userId}`);
    console.log(`User ${userId} joined their room`);
  });
  
  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

// ============================================================
// 3. Helmet Security Headers (with CSP configuration)
// ============================================================
const helmetConfig = {
  crossOriginResourcePolicy: {
    policy: 'cross-origin',
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
};

// In development, allow iframe embedding from localhost (for SSO testing)
if (process.env.NODE_ENV !== 'production') {
  helmetConfig.contentSecurityPolicy.directives.frameAncestors = [
    "'self'",
    'http://localhost:*',
    'http://127.0.0.1:*',
  ];
}

app.use(helmet(helmetConfig));

// ============================================================
// 4. Body Parsing & Cookie Parser
// ============================================================
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

// ============================================================
// 5. Security Middleware
// ============================================================
// MongoDB query injection prevention
app.use(mongoSanitize());

// HTTP parameter pollution prevention
app.use(hpp());

// ============================================================
// 6. Compression & Logging
// ============================================================
app.use(compression());

// Logging in development
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// ============================================================
// 7. Custom Middleware - Attach Socket.io & Cache Control
// ============================================================
app.use((req, res, next) => {
  // Attach Socket.io instance to request
  req.io = io;
  
  // Set cache control headers
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  
  next();
});

// ============================================================
// 8. MongoDB Connection
// ============================================================
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      // Mongoose 7+ doesn't need these options, but keeping for compatibility
      // useNewUrlParser: true,
      // useUnifiedTopology: true,
    });
    
    console.log(`MongoDB Connected: ${conn.connection.host}`);

    const InventoryItem = require('./models/InventoryItem');
    if (typeof InventoryItem.ensureSerialNumberIndex === 'function') {
      await InventoryItem.ensureSerialNumberIndex();
    }
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

connectDB();

// ============================================================
// 9. Routes - Mounted in Exact Order from Spec §2.1
// ============================================================

// Public routes (no auth required)
app.use('/api/scanner', require('./routes/scanner'));
app.use('/api/auth', require('./routes/auth'));

// Static file serving for uploads (NOT under /api)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// File upload routes
app.use('/api/upload', require('./routes/upload'));

// SSO auto-login (BEFORE protected routes, as per spec)
app.use('/api/auto-login', require('./routes/autoLogin'));

// Protected business routes (require authentication)
app.use('/api/assets', require('./routes/assets'));
app.use('/api/users', require('./routes/users'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/allocations', require('./routes/allocations'));
app.use('/api/component-types', require('./routes/componentTypes'));
app.use('/api/hr-inventory', require('./routes/hrInventory'));
app.use('/api/robotics-inventory', require('./routes/roboticsInventory'));
app.use('/api/workstations', require('./routes/workstations'));
app.use('/api/employee-kits', require('./routes/employeeKits'));
app.use('/api/software-accounts', require('./routes/softwareAccounts'));
app.use('/api/sso-audit', require('./routes/ssoAudit'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/settings', require('./routes/settings'));

// ============================================================
// 10. JSON Error Handler (for malformed request bodies)
// ============================================================
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      msg: 'Malformed JSON request body.',
    });
  }
  next(err);
});

// ============================================================
// 11. 404 Handler & Global Error Handler
// ============================================================
app.use(notFound);
app.use(errorHandler);

// ============================================================
// 12. Start Server
// ============================================================
const PORT = process.env.PORT || 5001;

server.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║   Byline IT Management System - Backend Server           ║
║   Environment: ${process.env.NODE_ENV || 'development'}                              ║
║   Port: ${PORT}                                              ║
║   API Base: http://localhost:${PORT}/api                      ║
║   Uploads: http://localhost:${PORT}/uploads                   ║
║   Socket.io: Ready                                        ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

// ============================================================
// 13. Graceful Shutdown
// ============================================================
const gracefulShutdown = async (signal) => {
  console.log(`\n${signal} received. Starting graceful shutdown...`);
  
  // Close server
  server.close(async () => {
    console.log('HTTP server closed');
    
    // Close database connection
    try {
      await mongoose.connection.close();
      console.log('MongoDB connection closed');
    } catch (error) {
      console.error('Error closing MongoDB connection:', error);
    }
    
    process.exit(0);
  });
  
  // Force shutdown after 10 seconds
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('UNCAUGHT EXCEPTION! Shutting down...');
  console.error(error.name, error.message);
  console.error(error.stack);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (error) => {
  console.error('UNHANDLED REJECTION! Shutting down...');
  console.error(error.name, error.message);
  server.close(() => {
    process.exit(1);
  });
});

module.exports = { app, server, io };

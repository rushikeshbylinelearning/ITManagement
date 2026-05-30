// server.js

require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const mongoose = require('mongoose');
const cors = require('cors');
const cookieParser = require('cookie-parser');

// ✅ ADDED: Import security and performance packages
const helmet = require('helmet');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const morgan = require('morgan');

const app = express();
const server = http.createServer(app);

// --- CORS Configuration ---
const corsAllowedOrigins = [
  'http://localhost:5174',
  'http://localhost:5173',
  'http://localhost:5175',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5175',
  'http://localhost:3000',
  'http://localhost:5180',
  'http://127.0.0.1:5180',
  'https://itmanagement.bylinelms.com',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
  ...(process.env.SCANNER_URL ? [process.env.SCANNER_URL] : []),
];

const corsOptions = {
  origin(origin, callback) {
    if (!origin || corsAllowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    if (
      process.env.NODE_ENV === 'development' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Scanner-Key'],
  credentials: true,
};
app.use(cors(corsOptions));

// --- Socket.io Setup ---
const io = new Server(server, {
    cors: corsOptions
});

// =================================================================
// --- ✅ CORE MIDDLEWARE & API HARDENING ---
// =================================================================

// Set security-related HTTP headers - allow iframe embedding from SSO portal
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      // Allow iframe embedding from SSO Portal
      frameAncestors: process.env.NODE_ENV === 'development' 
        ? ["'self'", "http://localhost:5173", "http://localhost:5174", "http://localhost:5175", "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://127.0.0.1:5175"]
        : ["'self'", "https://sso.legatolxp.online", "https://sso.bylinelms.com", "https://sso.leagatolxp.online"],
    },
  },
  // Disable X-Frame-Options since we're using CSP frame-ancestors instead
  frameguard: false,
}));

// Additional middleware to ensure X-Frame-Options is removed
app.use((req, res, next) => {
  res.removeHeader("X-Frame-Options");
  next();
});

// Body parser, reading data from body into req.body
app.use(express.json({ limit: '10kb' })); // Limit body payload to 10kb

// Cookie parser
app.use(cookieParser());

// Data sanitization against NoSQL query injection
app.use(mongoSanitize());

// Prevent HTTP Parameter Pollution
app.use(hpp());

// Compress all responses
app.use(compression());

// Development logging
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}

// Custom middleware to make socket.io available and prevent caching
app.use((req, res, next) => {
    req.io = io;
    res.set('Cache-Control', 'no-store'); // Prevent 304 Not Modified status
    next();
});

// --- Database Connection ---
mongoose.connect(process.env.MONGO_URI)
.then(() => console.log('MongoDB connected successfully.'))
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  });

// =================================================================
// ROUTE STRUCTURE
// =================================================================

// --- PUBLIC ROUTES ---
app.use('/api/scanner', require('./routes/scanner'));
app.use('/api/auth', require('./routes/auth'));
app.use('/uploads', express.static('uploads'));
app.use('/api/upload', require('./routes/upload'));

// --- SSO AUTO-LOGIN ROUTE (before protected routes) ---
app.use('/api/auto-login', require('./routes/autoLogin'));

// --- PROTECTED ROUTES ---
app.use('/api/assets', require('./routes/assets'));
app.use('/api/tickets', require('./routes/tickets'));
app.use('/api/users', require('./routes/users'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/allocations', require('./routes/allocations'));
app.use('/api/component-types', require('./routes/componentTypes'));
app.use('/api/inquiries', require('./routes/inquiries'));
app.use('/api/hr-inventory', require('./routes/hrInventory'));
app.use('/api/robotics-inventory', require('./routes/roboticsInventory'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/systems', require('./routes/systems'));

// =================================================================

// Return consistent JSON for malformed request bodies (instead of HTML parser errors)
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ msg: 'Malformed JSON request body.' });
  }
  return next(err);
});

// --- Socket.io Connection Logic ---
io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

// --- Start Server ---
const PORT = process.env.PORT || 5001;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
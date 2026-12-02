require('dotenv').config();

// Load application dependencies.
const express = require('express');
const path = require('path');
const logger = require('morgan');
const cookieParser = require('cookie-parser');
const passport = require('passport');
const cors = require('cors');

// Register Mongoose schemas and connect to MongoDB.
require('./server/models');
// Configure Passport authentication strategies.
require('./config/passport');

// Initialize the Express application.
const app = express();
app.disable('x-powered-by'); // 

// Configure HTTP middleware.
app.use(process.env.NODE_ENV === 'production' ? logger('combined') : logger('dev'));
app.use(cors());
app.use(cookieParser());
app.use(express.urlencoded({ limit: '250mb', extended: true }));
app.use(express.json({ limit: '250mb' }));
app.use(passport.initialize());

// Serve files from the public directory.
app.use(express.static(path.join(__dirname, 'public')));

// Register all route modules from server/routes.
require('./routers')(app);

// Return a welcome response from the API root.
app.get('/', (req, res) => res.status(200).json({
    message: 'Welcome to Node API',
}));

// Handle requests that do not match a route.
app.use((req, res) => {
    res.status(404).json({
        message: 'Route not found',
        path: req.originalUrl
    });
});

// Handle unexpected application errors.
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    console.error(err);
    return res.status(err.status || 500).json({
        message: process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : err.message
    });
});

module.exports = app;
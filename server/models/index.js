var mongoose = require('mongoose');

var gracefulShutdown;

var dbURI = process.env.MONGODB_URI
    || (process.env.NODE_ENV === 'production' ? process.env.MONGOLAB_URI : null)
    || 'mongodb://127.0.0.1:27017/bucketlist';

mongoose.connect(dbURI).catch(function (err) {
    console.error('Mongoose connection error: ' + err.message);
});

// CONNECTION EVENTS
mongoose.connection.on('connected', function () {
    console.log('Mongoose connected');
});

mongoose.connection.on('error', function (err) {
    console.log('Mongoose connection error: ' + err);
});

mongoose.connection.on('disconnected', function () {
    console.log('Mongoose disconnected');
});

// CAPTURE APP TERMINATION / RESTART EVENTS
// To be called when process is restarted or terminated
gracefulShutdown = function (msg, callback) {
    mongoose.connection.close().then(function () {
        console.log('Mongoose disconnected through ' + msg);
        callback();
    }).catch(function (err) {
        console.error('Mongoose disconnect error: ' + err.message);
        callback();
    });
};

// For nodemon restarts
process.once('SIGUSR2', function () {
    gracefulShutdown('nodemon restart', function () {
        process.kill(process.pid, 'SIGUSR2');
    });
});

// For app termination
process.on('SIGINT', function () {
    gracefulShutdown('app termination', function () {
        process.exit(0);
    });
});

// For Heroku app termination
process.on('SIGTERM', function () {
    gracefulShutdown('Heroku app termination', function () {
        process.exit(0);
    });
});

// BRING IN YOUR SCHEMAS & MODELS
require('./users');
require('./lists');
require('./refresh-sessions');

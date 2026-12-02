var passport = require('passport');
var LocalStrategy = require('passport-local').Strategy;
var User = require('../server/models/users');

passport.use(new LocalStrategy({
    usernameField: 'email'
},
    function (username, password, done) {
        User.findOne({ email: username }).then(async function (user) {
            // Return if user not found in database
            if (!user) {
                return done(null, false, {
                    message: 'User not found'
                });
            }
            // Return if password is wrong
            if (!await user.validPassword(password)) {
                return done(null, false, {
                    message: 'Password is wrong'
                });
            }
            if (user.needsPasswordRehash()) {
                await user.setPassword(password);
                await user.save();
            }
            // If credentials are correct, return the user object
            return done(null, user);
        }).catch(function (err) {
            done(err);
        });
    }
));
const { expressjwt: jwt } = require('express-jwt');
module.exports.auth = jwt({
    secret: process.env.JWT_SECRET || '',
    algorithms: ['HS256'],
    requestProperty: 'payload'
});
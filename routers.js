const fs = require("fs");
const path = require("path");

module.exports = function (app) {
    const routesDirectory = path.join(__dirname, "server", "routes");
    fs.readdirSync(routesDirectory).forEach(function (file) {
        if (file.substr(-3) == ".js") {
            require(path.join(routesDirectory, file))(app);
        }
    });
};
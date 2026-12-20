// Vercel's entry point. Vercel finds it by this express import.
// The server is bundled first (`npm run build:server`) because Vercel doesn't resolve "@shared/*" style imports.
require("express");
const { createWebApp } = require("./dist/server.js");

module.exports = createWebApp(require("./build/index.js"));

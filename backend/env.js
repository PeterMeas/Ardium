// Centralized environment loader
// - Reads .env once via dotenv
// - Exposes typed/configured constants for the app
// - Single source of truth for defaults, validation, and future overrides
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });


const cfg = {
  PORT: Number(process.env.PORT) || 8000,
  NODE_ENV: process.env.NODE_ENV || 'development'
};

module.exports = cfg;

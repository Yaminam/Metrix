// Startup file for cPanel "Setup Node.js App" (Passenger). It starts the
// self-contained Next.js server that `next build` produced in standalone mode.
process.env.NODE_ENV = "production";
// Passenger loads this file as CommonJS, so require() is intentional.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("./server.js");

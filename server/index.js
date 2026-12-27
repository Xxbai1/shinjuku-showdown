'use strict';

const path = require('node:path');
const http = require('node:http');
const express = require('express');
const { Server } = require('socket.io');

const config = require('./config');
const { version } = require('../package.json');
const RoomManager = require('./rooms/RoomManager');
const { registerSocketHandlers } = require('./socket/handlers');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || true },
});

const clientDir = path.join(__dirname, '..', 'client');
app.use(express.static(clientDir));
// Shared combat frame data, imported by the browser as an ES module.
app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'shinjuku-showdown', version });
});
// SPA-style fallback: invite links (/?room=ABC123) land on the home page.
app.get('*', (_req, res) => res.sendFile(path.join(clientDir, 'index.html')));

registerSocketHandlers(io, new RoomManager());

server.listen(config.port, config.host, () => {
  console.log(`Shinjuku Showdown running at http://localhost:${config.port}`);
});

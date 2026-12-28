import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMsg } from '@pet-bistro/shared';
import { RoomManager } from './RoomManager.js';
import type { KitchenRoom, PlayerSession } from './KitchenRoom.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const HEARTBEAT_MS = 25_000;

export const roomManager = new RoomManager();

const app = express();

// Enable compression for text/JSON/JS/CSS while skipping already-compressed binaries
app.use(
  compression({
    filter: (req, res) => {
      if (/\.(glb|webp|png|ogg|mp3|wav)$/i.test(req.path)) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

app.get('/healthz', (_req, res) => {
  res.status(200).json({
    ok: true,
    ...roomManager.getStats(),
  });
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(
    express.static(CLIENT_DIST, {
      setHeaders: (res, filePath) => {
        const norm = filePath.replace(/\\/g, '/');
        if (norm.endsWith('/index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (/\/assets\/.*-[A-Za-z0-9_-]{8,}\.(js|css)$/.test(norm)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (norm.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
        if (/\.glb$/i.test(norm)) {
          res.setHeader('Content-Type', 'model/gltf-binary');
        } else if (/\.webp$/i.test(norm)) {
          res.setHeader('Content-Type', 'image/webp');
        } else if (/\.png$/i.test(norm)) {
          res.setHeader('Content-Type', 'image/png');
        } else if (/\.ogg$/i.test(norm)) {
          res.setHeader('Content-Type', 'audio/ogg');
        }
      },
    })
  );

  // SPA fallback for /r/:roomId and root routes
  app.get('*', (req, res) => {
    if (
      req.path.startsWith('/ws') ||
      req.path === '/healthz' ||
      req.path.startsWith('/assets/')
    ) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
}

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const ws = client as TrackedSocket;
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, HEARTBEAT_MS);

wss.on('connection', (rawWs: WebSocket) => {
  const ws = rawWs as TrackedSocket;
  ws.isAlive = true;
  let joinedRoom: KitchenRoom | null = null;
  let session: PlayerSession | null = null;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (data) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(String(data)) as ClientMsg;
    } catch {
      return;
    }

    if (msg.type === 'join_room') {
      const room = roomManager.getOrCreate(
        msg.roomId,
        msg.mode ?? 'coop',
        msg.difficulty ?? 'easy',
        {
          noFailMode: msg.noFailMode,
          lightSabotage: msg.lightSabotage,
          tutorialCoop: msg.tutorialCoop,
        }
      );
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Máy chủ đang đầy phòng, vui lòng thử lại sau.' }));
        return;
      }
      const s = room.addOrReconnectPlayer(ws, msg.sessionToken, msg.name ?? 'Chef');
      if (!s) {
        ws.send(JSON.stringify({ type: 'error', message: 'Phòng đã đủ 2 người chơi.' }));
        return;
      }
      joinedRoom = room;
      session = s;
      ws.send(
        JSON.stringify({
          type: 'joined',
          roomId: room.id,
          sessionToken: s.sessionToken,
          chefIndex: s.chefIndex,
          side: s.side,
          snapshot: room.sim.getSnapshot(),
        })
      );
      room.broadcastSnapshot();
      return;
    }

    if (joinedRoom && session) {
      joinedRoom.handleMessage(session, msg);
    }
  });

  const cleanupSocket = () => {
    if (joinedRoom) {
      joinedRoom.detachSocket(ws);
      joinedRoom.broadcastSnapshot();
      joinedRoom = null;
    }
    session = null;
    ws.removeAllListeners();
  };

  ws.on('close', cleanupSocket);
  ws.on('error', cleanupSocket);
});

wss.on('close', () => {
  clearInterval(heartbeat);
});

const shutdown = () => {
  clearInterval(heartbeat);
  roomManager.destroyAll();
  wss.close();
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`Pet Bistro Rush server listening on http://${HOST}:${PORT} (WS: /ws, health: /healthz)`);
});

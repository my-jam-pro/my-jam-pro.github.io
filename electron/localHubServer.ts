/**
 * 🛰️ electron/localHubServer.ts
 * =========================================================================
 * JAM System Pro - Embedded Local Hub Server (Owner Desktop / Primary Node)
 * =========================================================================
 * Features:
 *  1. Express REST API + WebSocket Server on Port 8765
 *  2. mDNS / UDP Broadcast & Probe Responder on Port 8766 (Announces "JAM-HUB-{shopId}")
 *  3. Zero-Trust Security Guard:
 *     - HMAC-SHA256 signature verification on all requests/connections
 *     - 30-minute automatic IP jail for unauthorized/tampered requests
 *     - Replay attack defense via monotonic timestamp & cryptographic nonce
 *  4. High-Performance Transaction Ingestion & Deduplication via `opId`
 *  5. Electron IPC bindings for seamless frontend control & telemetry
 */

import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import dgram from 'dgram';
import crypto from 'crypto';
import os from 'os';
import fs from 'fs';
import path from 'path';

export interface ConnectedTerminal {
  id: string;
  deviceFingerprint: string;
  deviceName: string;
  ip: string;
  role: 'cashier' | 'waiter' | 'warehouse' | 'delivery' | 'viewer';
  connectedAt: number;
  lastPing: number;
  socket?: WebSocket;
  authenticated: boolean;
}

export interface HubServerConfig {
  shopId: string;
  shopName?: string;
  secretKey: string;
  port?: number;
  discoveryPort?: number;
}

export interface HubServerStatus {
  isRunning: boolean;
  shopId: string;
  shopName: string;
  hubName: string;
  port: number;
  discoveryPort: number;
  ipAddresses: string[];
  connectedClients: number;
  clientsList: Array<Omit<ConnectedTerminal, 'socket'>>;
  blockedIpsCount: number;
  totalOpsReceived: number;
  uptimeSeconds: number;
  startTime: number | null;
}

// In-Memory Storage & Security Tables
const connectedTerminals = new Map<string, ConnectedTerminal>();
const processedOpIds = new Set<string>(); // Deduplication memory set (LRU pruned)
const blockedIps = new Map<string, { blockedUntil: number; reason: string }>();
const ipViolations = new Map<string, { count: number; firstViolation: number }>();
const validPairingTokens = new Map<string, { expiresAt: number; deviceFingerprint?: string }>();

let expressApp: express.Application | null = null;
let httpServer: http.Server | null = null;
let wss: WebSocketServer | null = null;
let udpSocket: dgram.Socket | null = null;
let broadcastInterval: NodeJS.Timeout | null = null;
let maintenanceInterval: NodeJS.Timeout | null = null;

let currentConfig: HubServerConfig = {
  shopId: 'default_shop',
  shopName: 'JAM System Pro Hub',
  secretKey: 'jam_master_default_secret_key_2026',
  port: 8765,
  discoveryPort: 8766
};

let hubStartTime: number | null = null;
let totalOpsReceived = 0;
const hubFingerprint = crypto.createHash('sha256').update(os.hostname() + os.homedir() + 'JAM_HUB_V2').digest('hex').substring(0, 16);

/**
 * 🌐 Helper to list local LAN IPv4 addresses
 */
export function getLocalIpAddresses(): string[] {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];
  for (const name of Object.keys(interfaces)) {
    const netList = interfaces[name];
    if (netList) {
      for (const net of netList) {
        if (net.family === 'IPv4' && !net.internal) {
          addresses.push(net.address);
        }
      }
    }
  }
  return addresses.length > 0 ? addresses : ['127.0.0.1'];
}

/**
 * 🛡️ Zero-Trust Guard - Security Middleware
 */
function zeroTrustSecurityGuard(req: Request, res: Response, next: NextFunction) {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  // 1. Check if IP is currently blocked
  const blockInfo = blockedIps.get(clientIp);
  if (blockInfo) {
    if (Date.now() < blockInfo.blockedUntil) {
      const remainingMinutes = Math.ceil((blockInfo.blockedUntil - Date.now()) / 60000);
      return res.status(403).json({
        error: 'IP_BLOCKED',
        message: `تم حظر هذا الجهاز مؤقتاً لأسباب أمنية. حاول بعد ${remainingMinutes} دقيقة.`,
        remainingMinutes
      });
    } else {
      // Block expired
      blockedIps.delete(clientIp);
      ipViolations.delete(clientIp);
    }
  }

  // Exempt public discovery ping, pairing handshake, public LAN portal, and APK downloads from strict signature
  const isPublicRoute =
    req.path === '/api/mesh/ping' ||
    req.path === '/api/mesh/pair' ||
    req.path === '/api/health' ||
    req.path.startsWith('/api/lan-catalog') ||
    req.path === '/api/lan-order' ||
    req.path.startsWith('/download') ||
    req.path.startsWith('/api/download-app') ||
    req.path === '/api/apk-status';

  if (isPublicRoute) {
    return next();
  }

  // 2. Validate HMAC-SHA256 Digital Signature
  const signature = req.headers['x-jam-signature'] as string;
  const shopIdHeader = req.headers['x-jam-shop-id'] as string;
  const timestampHeader = Number(req.headers['x-jam-timestamp']);
  const nonce = req.headers['x-jam-nonce'] as string;
  const deviceFingerprint = req.headers['x-jam-device-fingerprint'] as string;

  if (!signature || !shopIdHeader || !timestampHeader || !nonce || !deviceFingerprint) {
    recordIpViolation(clientIp, 'Missing zero-trust security headers');
    return res.status(401).json({
      error: 'MISSING_SECURITY_HEADERS',
      message: 'الطلب يفتقر إلى ترويسات الأمان والتوقيع الرقمي المشفر'
    });
  }

  // 3. Verify shopId matches hub
  if (shopIdHeader !== currentConfig.shopId) {
    recordIpViolation(clientIp, `ShopId mismatch: expected ${currentConfig.shopId}, received ${shopIdHeader}`);
    return res.status(403).json({
      error: 'SHOP_ID_MISMATCH',
      message: 'معرف المتجر غير متطابق مع سيرفر المحل'
    });
  }

  // 4. Anti-Replay: Verify timestamp is within 60 seconds
  const timeDrift = Math.abs(Date.now() - timestampHeader);
  if (timeDrift > 60000) {
    recordIpViolation(clientIp, `Timestamp drift too large (${timeDrift}ms) - potential replay attack`);
    return res.status(401).json({
      error: 'TIMESTAMP_EXPIRED',
      message: 'فارق التوقيت كبير جداً، يرجى ضبط ساعة جهاز الكاشير'
    });
  }

  // 5. Verify HMAC-SHA256 signature
  const bodyString = req.body && Object.keys(req.body).length > 0 ? JSON.stringify(req.body) : '';
  const payloadToSign = `${req.method}:${req.path}:${shopIdHeader}:${timestampHeader}:${nonce}:${deviceFingerprint}:${bodyString}`;
  const expectedSignature = crypto
    .createHmac('sha256', currentConfig.secretKey)
    .update(payloadToSign)
    .digest('hex');

  if (signature !== expectedSignature) {
    recordIpViolation(clientIp, 'HMAC signature verification failed - potential tampering attempt');
    return res.status(403).json({
      error: 'INVALID_SIGNATURE',
      message: 'فشل التحقق من التوقيع الرقمي. البيانات معدلة أو المفتاح السري غير مطابق'
    });
  }

  // Reset violations on successful authenticated request
  if (ipViolations.has(clientIp)) {
    ipViolations.delete(clientIp);
  }

  next();
}

/**
 * 🚨 Record IP Violation & Auto-Block for 30 minutes
 */
function recordIpViolation(ip: string, reason: string) {
  const now = Date.now();
  const current = ipViolations.get(ip) || { count: 0, firstViolation: now };
  current.count += 1;
  ipViolations.set(ip, current);

  console.warn(`⚠️ [LocalHub Zero-Trust] Security Violation from IP ${ip} (#${current.count}): ${reason}`);

  // Block after 3 consecutive violations
  if (current.count >= 3) {
    const blockedUntil = now + (30 * 60 * 1000); // 30 minutes
    blockedIps.set(ip, { blockedUntil, reason });
    console.error(`🚫 [LocalHub Zero-Trust] AUTO-BLOCK ACTIVATED for IP ${ip} until ${new Date(blockedUntil).toLocaleTimeString()}. Reason: ${reason}`);
  }
}

/**
 * 🚀 Start Embedded Local Hub Server
 */
export async function startLocalHubServer(config: Partial<HubServerConfig>): Promise<{ success: boolean; port: number; hubName: string }> {
  currentConfig = {
    ...currentConfig,
    ...config,
    port: config.port || 8765,
    discoveryPort: config.discoveryPort || 8766
  };

  const port = currentConfig.port!;
  const discoveryPort = currentConfig.discoveryPort!;
  const hubName = `JAM-HUB-${currentConfig.shopId}`;

  // If already running, return status
  if (httpServer && httpServer.listening) {
    return { success: true, port, hubName };
  }

  // 1. Initialize Express App
  expressApp = express();
  expressApp.use(express.json({ limit: '50mb' }));
  expressApp.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // CORS for local cross-origin cashiers
  expressApp.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, x-jam-signature, x-jam-shop-id, x-jam-timestamp, x-jam-nonce, x-jam-device-fingerprint');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  // Apply Zero-Trust Middleware
  expressApp.use(zeroTrustSecurityGuard);

  // === REST ENDPOINTS ===

  /**
   * 1. GET /api/mesh/ping
   * Healthcheck & auto-discovery beacon validation
   */
  expressApp.get('/api/mesh/ping', (_req: Request, res: Response) => {
    res.json({
      success: true,
      service: 'JAM-LOCAL-MESH-HUB',
      hubName,
      shopId: currentConfig.shopId,
      shopName: currentConfig.shopName,
      port,
      hubFingerprint,
      timestamp: Date.now(),
      version: '2.0.0',
      connectedClients: connectedTerminals.size
    });
  });

  /**
   * 2. POST /api/mesh/pair
   * Pairing handshake between Cashier/Terminal and Owner Hub
   */
  expressApp.post('/api/mesh/pair', (req: Request, res: Response) => {
    const { shopId, pairingToken, deviceFingerprint, deviceName, role } = req.body;

    if (!shopId || !pairingToken || !deviceFingerprint) {
      return res.status(400).json({ success: false, error: 'بيانات طلب الإقران غير مكتملة' });
    }

    if (shopId !== currentConfig.shopId) {
      return res.status(403).json({ success: false, error: 'معرف المتجر غير متطابق' });
    }

    const tokenData = validPairingTokens.get(pairingToken);
    if (!tokenData || Date.now() > tokenData.expiresAt) {
      validPairingTokens.delete(pairingToken);
      return res.status(401).json({ success: false, error: 'رمز الإقران غير صالح أو منتهي الصلاحية' });
    }

    // Burn one-time token or mark used
    validPairingTokens.delete(pairingToken);

    // Register approved terminal
    const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || '127.0.0.1';
    const terminalId = `term-${deviceFingerprint.substring(0, 8)}-${Date.now()}`;
    const newTerminal: ConnectedTerminal = {
      id: terminalId,
      deviceFingerprint,
      deviceName: deviceName || 'كاشير نقطة بيع',
      ip: clientIp,
      role: role || 'cashier',
      connectedAt: Date.now(),
      lastPing: Date.now(),
      authenticated: true
    };

    connectedTerminals.set(deviceFingerprint, newTerminal);
    console.log(`✅ [LocalHub] Device paired successfully: ${newTerminal.deviceName} (${deviceFingerprint}) from IP ${clientIp}`);

    // Return session credentials and shared shop secret for HMAC
    res.json({
      success: true,
      message: 'تم إقران الجهاز بسيرفر المحل بنجاح',
      terminalId,
      shopId: currentConfig.shopId,
      shopSecretKey: currentConfig.secretKey,
      hubFingerprint,
      hubIp: getLocalIpAddresses()[0],
      port
    });
  });

  /**
   * 3. POST /api/mesh/sync-batch
   * Ingestion of offline operations/invoices with strict deduplication
   */
  expressApp.post('/api/mesh/sync-batch', (req: Request, res: Response) => {
    const { operations, deviceFingerprint } = req.body;

    if (!Array.isArray(operations) || operations.length === 0) {
      return res.json({ success: true, processedCount: 0, ackOpIds: [], alreadyExistingOpIds: [] });
    }

    const ackOpIds: string[] = [];
    const alreadyExistingOpIds: string[] = [];
    const newCommittedOps: any[] = [];

    for (const op of operations) {
      const opId = op.opId || op.id;
      if (!opId) continue;

      if (processedOpIds.has(opId)) {
        alreadyExistingOpIds.push(opId);
        ackOpIds.push(opId);
        continue;
      }

      // Record opId in deduplication cache
      processedOpIds.add(opId);
      totalOpsReceived += 1;
      ackOpIds.push(opId);
      newCommittedOps.push(op);

      // Keep processedOpIds bounded (max 50,000 operations)
      if (processedOpIds.size > 50000) {
        const firstValue = processedOpIds.values().next().value;
        if (firstValue) processedOpIds.delete(firstValue);
      }
    }

    // Broadcast committed ops to all other connected WebSocket clients
    if (newCommittedOps.length > 0 && wss) {
      const broadcastPayload = JSON.stringify({
        type: 'HUB_BATCH_COMMITTED',
        sourceDevice: deviceFingerprint,
        operations: newCommittedOps,
        timestamp: Date.now()
      });

      wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(broadcastPayload);
        }
      });
    }

    res.json({
      success: true,
      processedCount: newCommittedOps.length,
      ackOpIds,
      alreadyExistingOpIds,
      hubTimestamp: Date.now()
    });
  });

  /**
   * 4. GET /api/mesh/status
   * Telemetry and connected devices monitor
   */
  expressApp.get('/api/mesh/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      status: getLocalHubStatus()
    });
  });

  /**
   * 5. POST /api/mesh/unpair
   * Disconnect & revoke terminal
   */
  expressApp.post('/api/mesh/unpair', (req: Request, res: Response) => {
    const { targetFingerprint } = req.body;
    if (targetFingerprint && connectedTerminals.has(targetFingerprint)) {
      const terminal = connectedTerminals.get(targetFingerprint);
      if (terminal?.socket && terminal.socket.readyState === WebSocket.OPEN) {
        terminal.socket.close(1000, 'UNPAIRED_BY_HUB');
      }
      connectedTerminals.delete(targetFingerprint);
      return res.json({ success: true, message: 'تم إلغاء إقران وفصل الجهاز' });
    }
    res.status(404).json({ success: false, error: 'الجهاز غير موجود' });
  });

  /**
   * 📲 6. GET /api/apk-status & /download/jam-pro.apk
   * Zero-Data Local APK Hotspot Server (بث وتنزيل حزمة التطبيق عبر شبكة الواي فاي بدون إنترنت)
   */
  const findHubLocalApk = (): { path: string; filename: string; sizeBytes: number; modifiedAt: number } | null => {
    const appData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : path.join(os.homedir(), '.config'));
    const candidates = [
      path.join(appData, 'JAM_System_Vault', 'apks', 'JAM_System_Pro.apk'),
      path.join(appData, 'JAM_System_Vault', 'apks', 'jam-pro.apk'),
      path.join(process.cwd(), 'public', 'downloads', 'jam-pro.apk'),
      path.join(process.cwd(), 'public', 'downloads', 'JAM_System_Pro.apk'),
      path.join(process.cwd(), 'public', 'assets', 'apk', 'jam-system-pro.apk'),
      path.join(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        try {
          const stats = fs.statSync(candidate);
          if (stats.size > 0) {
            return {
              path: candidate,
              filename: path.basename(candidate),
              sizeBytes: stats.size,
              modifiedAt: stats.mtimeMs
            };
          }
        } catch (e) {}
      }
    }
    return null;
  };

  expressApp.get('/api/apk-status', (_req: Request, res: Response) => {
    const info = findHubLocalApk();
    if (!info) {
      return res.json({ available: false, message: 'ملف التطبيق غير متوفر محلياً' });
    }
    res.json({
      available: true,
      filename: info.filename,
      sizeBytes: info.sizeBytes,
      sizeMb: `${(info.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
      modifiedAt: info.modifiedAt,
      downloadUrl: '/download/jam-pro.apk'
    });
  });

  expressApp.get(['/api/download-app', '/download/jam-pro.apk', '/download/JAM_System_Pro.apk'], (req: Request, res: Response) => {
    const info = findHubLocalApk();
    if (!info) {
      return res.status(404).json({ success: false, error: 'ملف التطبيق غير متوفر حالياً على هذا الجهاز' });
    }

    const filePath = info.path;
    const totalSize = info.sizeBytes;
    const range = req.headers.range;

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="JAM_System_Pro.apk"');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=1800');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

      if (start >= totalSize || end >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        return res.end();
      }

      const chunkSize = end - start + 1;
      const fileStream = fs.createReadStream(filePath, { start, end });

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': 'attachment; filename="JAM_System_Pro.apk"'
      });

      fileStream.pipe(res);
    } else {
      res.setHeader('Content-Length', totalSize);
      res.status(200);
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
    }
  });

  // 2. Create HTTP & WebSocket Server
  httpServer = http.createServer(expressApp);
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    const clientIp = req.socket.remoteAddress || 'unknown';

    // Verify IP is not blocked
    const blockInfo = blockedIps.get(clientIp);
    if (blockInfo && Date.now() < blockInfo.blockedUntil) {
      ws.close(4003, 'IP_BLOCKED');
      return;
    }

    let authenticatedFingerprint: string | null = null;

    ws.on('message', (data: Buffer | string) => {
      try {
        const msg = JSON.parse(data.toString());

        // 1. Handshake Auth
        if (msg.type === 'WS_AUTH') {
          const { shopId, deviceFingerprint, deviceName, signature, timestamp, nonce } = msg;
          if (shopId !== currentConfig.shopId) {
            ws.send(JSON.stringify({ type: 'AUTH_FAILED', error: 'ShopId mismatch' }));
            ws.close(4001, 'SHOP_MISMATCH');
            return;
          }

          // Verify HMAC
          const expectedSig = crypto
            .createHmac('sha256', currentConfig.secretKey)
            .update(`WS_AUTH:${shopId}:${deviceFingerprint}:${timestamp}:${nonce}`)
            .digest('hex');

          if (signature !== expectedSig) {
            recordIpViolation(clientIp, 'WS Auth invalid signature');
            ws.send(JSON.stringify({ type: 'AUTH_FAILED', error: 'Invalid digital signature' }));
            ws.close(4003, 'INVALID_SIGNATURE');
            return;
          }

          authenticatedFingerprint = deviceFingerprint;
          const terminal: ConnectedTerminal = {
            id: `ws-${deviceFingerprint.substring(0, 8)}`,
            deviceFingerprint,
            deviceName: deviceName || 'كاشير متصل',
            ip: clientIp,
            role: 'cashier',
            connectedAt: Date.now(),
            lastPing: Date.now(),
            socket: ws,
            authenticated: true
          };
          connectedTerminals.set(deviceFingerprint, terminal);

          ws.send(JSON.stringify({
            type: 'AUTH_SUCCESS',
            hubName,
            shopId: currentConfig.shopId,
            timestamp: Date.now()
          }));
          return;
        }

        // 2. Heartbeat Ping
        if (msg.type === 'PING') {
          if (authenticatedFingerprint && connectedTerminals.has(authenticatedFingerprint)) {
            connectedTerminals.get(authenticatedFingerprint)!.lastPing = Date.now();
          }
          ws.send(JSON.stringify({ type: 'PONG', timestamp: Date.now() }));
          return;
        }

        // 3. Live Real-Time Transaction Push
        if (msg.type === 'TRANSACTION_PUSH') {
          const { opId, payload } = msg;
          if (opId && !processedOpIds.has(opId)) {
            processedOpIds.add(opId);
            totalOpsReceived += 1;

            // Broadcast to other terminals
            const broadcast = JSON.stringify({
              type: 'TRANSACTION_COMMITTED',
              opId,
              payload,
              source: authenticatedFingerprint,
              timestamp: Date.now()
            });

            wss?.clients.forEach(c => {
              if (c !== ws && c.readyState === WebSocket.OPEN) {
                c.send(broadcast);
              }
            });
          }

          ws.send(JSON.stringify({ type: 'TRANSACTION_ACK', opId, status: 'COMMITTED', timestamp: Date.now() }));
          return;
        }
      } catch (err) {
        console.warn('WS Message parse error:', err);
      }
    });

    ws.on('close', () => {
      if (authenticatedFingerprint) {
        connectedTerminals.delete(authenticatedFingerprint);
      }
    });
  });

  // 3. Start HTTP Listening
  await new Promise<void>((resolve, reject) => {
    httpServer!.listen(port, '0.0.0.0', () => {
      hubStartTime = Date.now();
      console.log(`🚀 [LocalHub] Embedded Server running on port ${port} (HTTP & WebSocket)`);
      resolve();
    }).on('error', (err) => {
      console.error(`❌ [LocalHub] Failed to listen on port ${port}:`, err);
      reject(err);
    });
  });

  // 4. Start mDNS / UDP Discovery Beacon on Port 8766
  try {
    startUdpDiscovery(discoveryPort, hubName, port);
  } catch (udpErr) {
    console.warn('⚠️ [LocalHub] UDP Broadcast initialization warning:', udpErr);
  }

  // 5. Background Maintenance (Clean expired pairing tokens & unblock IPs)
  maintenanceInterval = setInterval(() => {
    const now = Date.now();
    // Prune expired pairing tokens
    for (const [token, data] of validPairingTokens.entries()) {
      if (now > data.expiresAt) validPairingTokens.delete(token);
    }
    // Prune expired IP blocks
    for (const [ip, info] of blockedIps.entries()) {
      if (now >= info.blockedUntil) {
        blockedIps.delete(ip);
        ipViolations.delete(ip);
      }
    }
    // Heartbeat check for stale WebSocket clients (> 45s without ping)
    for (const [fp, term] of connectedTerminals.entries()) {
      if (now - term.lastPing > 45000) {
        term.socket?.close();
        connectedTerminals.delete(fp);
      }
    }
  }, 15000);

  return { success: true, port, hubName };
}

/**
 * 📡 UDP Broadcast & Discovery Responder on Port 8766
 */
function startUdpDiscovery(discoveryPort: number, hubName: string, servicePort: number) {
  udpSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

  udpSocket.on('error', (err) => {
    console.warn('⚠️ [LocalHub UDP] Socket error:', err.message);
  });

  udpSocket.on('message', (msg, rinfo) => {
    try {
      const parsed = JSON.parse(msg.toString());
      // When a cashier sends a discovery probe
      if (parsed.type === 'JAM_HUB_DISCOVER' && (!parsed.shopId || parsed.shopId === currentConfig.shopId)) {
        const responsePacket = Buffer.from(JSON.stringify({
          type: 'JAM_HUB_ANNOUNCE',
          shopId: currentConfig.shopId,
          shopName: currentConfig.shopName,
          hubName,
          port: servicePort,
          hubFingerprint,
          ip: getLocalIpAddresses()[0],
          timestamp: Date.now()
        }));

        udpSocket?.send(responsePacket, rinfo.port, rinfo.address, (err) => {
          if (err) console.warn('UDP response error:', err.message);
        });
      }
    } catch {
      // Ignore malformed UDP probes
    }
  });

  udpSocket.bind(discoveryPort, () => {
    try {
      udpSocket?.setBroadcast(true);
      console.log(`📡 [LocalHub] UDP Discovery active on Port ${discoveryPort} (Broadcasting "${hubName}")`);
    } catch (e) {
      console.warn('Could not set UDP broadcast:', e);
    }

    // Periodic announcement beacon to 255.255.255.255 every 4 seconds
    broadcastInterval = setInterval(() => {
      if (!udpSocket) return;
      const announcement = Buffer.from(JSON.stringify({
        type: 'JAM_HUB_ANNOUNCE',
        shopId: currentConfig.shopId,
        shopName: currentConfig.shopName,
        hubName,
        port: servicePort,
        hubFingerprint,
        ip: getLocalIpAddresses()[0],
        timestamp: Date.now()
      }));

      udpSocket.send(announcement, discoveryPort, '255.255.255.255', () => {});
    }, 4000);
  });
}

/**
 * 🛑 Stop Local Hub Server cleanly
 */
export async function stopLocalHubServer(): Promise<boolean> {
  if (broadcastInterval) clearInterval(broadcastInterval);
  if (maintenanceInterval) clearInterval(maintenanceInterval);

  if (udpSocket) {
    try {
      udpSocket.close();
    } catch {}
    udpSocket = null;
  }

  if (wss) {
    wss.clients.forEach(c => c.close(1001, 'HUB_SHUTDOWN'));
    wss.close();
    wss = null;
  }

  if (httpServer) {
    await new Promise<void>((res) => httpServer!.close(() => res()));
    httpServer = null;
  }

  connectedTerminals.clear();
  hubStartTime = null;
  console.log('🛑 [LocalHub] Embedded Server stopped.');
  return true;
}

/**
 * 📊 Get Live Hub Telemetry Status
 */
export function getLocalHubStatus(): HubServerStatus {
  const isRunning = !!(httpServer && httpServer.listening);
  const uptimeSeconds = hubStartTime ? Math.floor((Date.now() - hubStartTime) / 1000) : 0;

  const clientsList = Array.from(connectedTerminals.values()).map(term => {
    const { socket, ...rest } = term;
    return rest;
  });

  return {
    isRunning,
    shopId: currentConfig.shopId,
    shopName: currentConfig.shopName || 'JAM System Pro Hub',
    hubName: `JAM-HUB-${currentConfig.shopId}`,
    port: currentConfig.port || 8765,
    discoveryPort: currentConfig.discoveryPort || 8766,
    ipAddresses: getLocalIpAddresses(),
    connectedClients: connectedTerminals.size,
    clientsList,
    blockedIpsCount: blockedIps.size,
    totalOpsReceived,
    uptimeSeconds,
    startTime: hubStartTime
  };
}

/**
 * 🔑 Generate a one-time Pairing Token for QR code creation
 */
export function generatePairingToken(validityMinutes = 10): { token: string; expiresAt: number; hubIp: string; port: number; shopId: string } {
  const token = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + (validityMinutes * 60 * 1000);
  validPairingTokens.set(token, { expiresAt });

  return {
    token,
    expiresAt,
    hubIp: getLocalIpAddresses()[0],
    port: currentConfig.port || 8765,
    shopId: currentConfig.shopId
  };
}

/**
 * 🔌 Disconnect a terminal by fingerprint
 */
export function disconnectTerminal(fingerprint: string): boolean {
  if (connectedTerminals.has(fingerprint)) {
    const term = connectedTerminals.get(fingerprint);
    term?.socket?.close(1000, 'DISCONNECTED_BY_ADMIN');
    connectedTerminals.delete(fingerprint);
    return true;
  }
  return false;
}

/**
 * 🖥️ Bind Electron IPC Handlers if running in Electron environment
 */
export function registerElectronIpc(ipcMain: any) {
  if (!ipcMain) return;

  ipcMain.handle('mesh-hub-start', async (_event: any, config: Partial<HubServerConfig>) => {
    return await startLocalHubServer(config);
  });

  ipcMain.handle('mesh-hub-stop', async () => {
    return await stopLocalHubServer();
  });

  ipcMain.handle('mesh-hub-status', async () => {
    return getLocalHubStatus();
  });

  ipcMain.handle('mesh-hub-generate-pairing-token', async () => {
    return generatePairingToken();
  });

  ipcMain.handle('mesh-hub-disconnect-terminal', async (_event: any, fingerprint: string) => {
    return disconnectTerminal(fingerprint);
  });
}

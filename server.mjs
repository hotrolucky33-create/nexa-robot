import { createReadStream, watch } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));
const root = resolve(projectRoot, "public");
const threeBuildRoot = resolve(projectRoot, "node_modules/three/build");
const port = Number(process.env.PORT) || 3000;
const raft = { x: 1100, y: 700, width: 720, height: 420, level: 1 };
const players = new Map();
const loot = [];
const clients = new Set();
const reloadClients = new Set();
const stock = { water: 0 };
const structures = { purifier: false, nets: 0 };
const resourceTypes = ["wood", "wood", "leaves", "leaves", "scrap", "coconut", "water"];
const raftUpgradeCosts = {
  2: { wood: 12, leaves: 4 },
  3: { wood: 22, scrap: 6 }
};
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};
let lastTick = Date.now();
let nextLootId = 1;
let nextPlayerNumber = 1;
let purifierClock = 0;
let netClock = 0;
let lastBroadcast = Date.now();

function randomResource() {
  const angle = Math.random() * Math.PI * 2;
  const distance = 440 + Math.random() * 450;
  const type = resourceTypes[Math.floor(Math.random() * resourceTypes.length)];
  loot.push({
    id: nextLootId++,
    type,
    x: raft.x + Math.cos(angle) * distance,
    y: raft.y + Math.sin(angle) * distance * 0.7,
    wobble: Math.random() * Math.PI * 2
  });
}

for (let index = 0; index < 16; index += 1) randomResource();

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    x: player.x,
    y: player.y,
    color: player.color,
    health: player.health,
    hunger: player.hunger,
    thirst: player.thirst,
    inventory: player.inventory,
    alive: player.alive
  };
}

function snapshot() {
  return {
    players: [...players.values()].map(publicPlayer),
    loot,
    raft,
    stock,
    structures,
    serverTime: Date.now()
  };
}

function broadcast() {
  const data = `data: ${JSON.stringify(snapshot())}\n\n`;
  for (const response of clients) response.write(data);
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) throw new Error("Dữ liệu gửi lên quá lớn.");
  }
  try {
    return JSON.parse(body || "{}");
  } catch {
    throw new Error("Dữ liệu gửi lên không hợp lệ.");
  }
}

function getPlayer(id) {
  const player = players.get(id);
  if (!player) return null;
  player.lastSeen = Date.now();
  return player;
}

function addInventory(player, type, amount = 1) {
  player.inventory[type] = (player.inventory[type] || 0) + amount;
}

function raftBounds() {
  return {
    x: raft.width / 2 - 90,
    y: raft.height / 2 - 70
  };
}

function handleAction(player, action) {
  if (!player.alive && action.type !== "respawn") {
    return { error: "Bạn đã kiệt sức. Hãy hồi sinh để tiếp tục." };
  }

  if (action.type === "move") {
    const dx = Number(action.dx);
    const dy = Number(action.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { error: "Hướng di chuyển không hợp lệ." };
    const magnitude = Math.hypot(dx, dy) || 1;
    player.input = { x: dx / magnitude, y: dy / magnitude };
    player.destination = null;
    return { ok: true };
  }

  if (action.type === "move_to") {
    const x = Number(action.x);
    const y = Number(action.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: "Vị trí di chuyển không hợp lệ." };
    const bounds = raftBounds();
    player.destination = {
      x: Math.max(raft.x - bounds.x, Math.min(raft.x + bounds.x, x)),
      y: Math.max(raft.y - bounds.y, Math.min(raft.y + bounds.y, y))
    };
    player.input = { x: 0, y: 0 };
    return { ok: true };
  }

  if (action.type === "hook") {
    const target = loot
      .map((item) => ({ item, distance: Math.hypot(item.x - player.x, item.y - player.y) }))
      .filter(({ distance }) => distance <= 320)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!target) return { error: "Chưa có vật phẩm nào trong tầm móc." };
    const index = loot.findIndex((item) => item.id === target.item.id);
    if (index < 0) return { error: "Vật phẩm đã được người chơi khác nhặt mất." };
    const [item] = loot.splice(index, 1);
    if (item.type === "water") {
      addInventory(player, "water", 2);
      return { ok: true, message: "Nhặt được một thùng nước ngọt (+2)." };
    }
    addInventory(player, item.type);
    return { ok: true, message: `Đã kéo ${resourceNames[item.type]} lên bè.` };
  }

  if (action.type === "eat") {
    if (player.inventory.coconut < 1) return { error: "Bạn cần một quả dừa để ăn." };
    player.inventory.coconut -= 1;
    player.hunger = Math.min(100, player.hunger + 32);
    return { ok: true, message: "Dừa tươi giúp bạn hồi sức." };
  }

  if (action.type === "drink") {
    if (player.inventory.water > 0) player.inventory.water -= 1;
    else if (stock.water > 0) stock.water -= 1;
    else return { error: "Bạn chưa có nước ngọt. Hãy nhặt thùng nước hoặc chế tạo máy lọc." };
    player.thirst = Math.min(100, player.thirst + 38);
    return { ok: true, message: "Đã uống một ngụm nước mát." };
  }

  if (action.type === "craft") {
    const recipes = {
      purifier: { wood: 5, leaves: 4, scrap: 3 },
      net: { wood: 4, leaves: 3, scrap: 1 }
    };
    if (action.item === "raft") {
      const nextLevel = raft.level + 1;
      const recipe = raftUpgradeCosts[nextLevel];
      if (!recipe) return { error: "Bè gỗ đã đạt cấp tối đa." };
      if (Object.entries(recipe).some(([resource, amount]) => player.inventory[resource] < amount)) {
        return { error: "Chưa đủ nguyên liệu để nâng cấp bè." };
      }
      for (const [resource, amount] of Object.entries(recipe)) player.inventory[resource] -= amount;
      raft.level = nextLevel;
      raft.width = 720 + (nextLevel - 1) * 180;
      raft.height = 420 + (nextLevel - 1) * 100;
      return { ok: true, message: `Bè gỗ đã được nâng lên cấp ${nextLevel}. Khu vực di chuyển đã mở rộng!` };
    }
    const recipe = recipes[action.item];
    if (!recipe) return { error: "Công thức chế tạo không tồn tại." };
    if (action.item === "purifier" && structures.purifier) {
      return { error: "Bè đã có máy lọc nước rồi." };
    }
    if (Object.entries(recipe).some(([resource, amount]) => player.inventory[resource] < amount)) {
      return { error: "Chưa đủ nguyên liệu để chế tạo." };
    }
    for (const [resource, amount] of Object.entries(recipe)) player.inventory[resource] -= amount;
    if (action.item === "purifier") {
      structures.purifier = true;
      purifierClock = 0;
      return { ok: true, message: "Đã dựng máy lọc nước. Nước sẽ được chia sẻ trên bè." };
    }
    structures.nets += 1;
    return { ok: true, message: "Lưới hứng đã được thả xuống biển." };
  }

  if (action.type === "respawn") {
    player.health = 100;
    player.hunger = 70;
    player.thirst = 70;
    player.alive = true;
    player.x = raft.x + (Math.random() - 0.5) * 180;
    player.y = raft.y + (Math.random() - 0.5) * 100;
    return { ok: true, message: "Bạn đã trở lại cuộc chơi." };
  }

  return { error: "Thao tác không được hỗ trợ." };
}

const resourceNames = {
  wood: "gỗ trôi",
  leaves: "lá cọ",
  scrap: "kim loại vụn",
  coconut: "dừa tươi"
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/api/state" && request.method === "GET") {
    return sendJson(response, 200, snapshot());
  }

  if (url.pathname === "/api/reload" && request.method === "GET") {
    if (process.env.NODE_ENV === "production") return sendJson(response, 404, { error: "Không tìm thấy trang." });
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    response.write("event: ready\ndata: connected\n\n");
    reloadClients.add(response);
    request.on("close", () => reloadClients.delete(response));
    return;
  }

  if (url.pathname === "/api/events" && request.method === "GET") {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    response.write(`data: ${JSON.stringify(snapshot())}\n\n`);
    clients.add(response);
    request.on("close", () => clients.delete(response));
    return;
  }

  if (url.pathname === "/api/join" && request.method === "POST") {
    try {
      const body = await readJson(request);
      const name = String(body.name || "").trim().replace(/[<>]/g, "").slice(0, 18);
      if (name.length < 2) return sendJson(response, 400, { error: "Tên cần có ít nhất 2 ký tự." });
      if (players.size >= 24) return sendJson(response, 503, { error: "Phòng đã đầy. Hãy thử lại sau nhé." });
      const id = randomUUID();
      const palette = ["#ffbd69", "#ff8e9e", "#8fe0bc", "#88b8ff", "#d0a4ff", "#ffe27a"];
      const player = {
        id,
        name,
        color: palette[(nextPlayerNumber - 1) % palette.length],
        x: raft.x + (Math.random() - 0.5) * 180,
        y: raft.y + (Math.random() - 0.5) * 100,
        health: 100,
        hunger: 100,
        thirst: 100,
        alive: true,
        input: { x: 0, y: 0 },
        inventory: { wood: 0, leaves: 0, scrap: 0, coconut: 0, water: 0 },
        lastAction: 0,
        lastSeen: Date.now()
      };
      players.set(id, player);
      nextPlayerNumber += 1;
      broadcast();
      return sendJson(response, 201, { id, player: publicPlayer(player) });
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  }

  if (url.pathname === "/api/action" && request.method === "POST") {
    try {
      const body = await readJson(request);
      const player = getPlayer(String(body.id || ""));
      if (!player) return sendJson(response, 404, { error: "Không tìm thấy người chơi. Hãy tham gia phòng lại." });
      const isMovement = body.action?.type === "move" || body.action?.type === "move_to";
      if (!isMovement && Date.now() - player.lastAction < 350) {
        return sendJson(response, 429, { error: "Thao tác quá nhanh, thử lại nhé." });
      }
      if (!isMovement) player.lastAction = Date.now();
      const result = handleAction(player, body.action || {});
      if (result.ok) broadcast();
      return sendJson(response, result.error ? 400 : 200, result);
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return sendJson(response, 405, { error: "Phương thức không được hỗ trợ." });
  }

  const requestedPath = decodeURIComponent(url.pathname);
  let filePath;
  if (requestedPath.startsWith("/vendor/three/")) {
    const fileName = requestedPath.slice("/vendor/three/".length);
    if (!["three.module.js", "three.core.js"].includes(fileName)) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return response.end("Không tìm thấy trang.");
    }
    filePath = resolve(threeBuildRoot, fileName);
  } else {
    const relativePath = requestedPath === "/" ? "/index.html" : requestedPath;
    filePath = resolve(root, `.${relativePath}`);
    if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
      response.writeHead(403);
      return response.end("Forbidden");
    }
  }

  try {
    const details = await stat(filePath);
    if (!details.isFile()) throw new Error("Not a file");
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff"
    });
    if (request.method === "HEAD") return response.end();
    return createReadStream(filePath).pipe(response);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return response.end("Không tìm thấy trang.");
  }
});

setInterval(() => {
  const now = Date.now();
  const delta = Math.min((now - lastTick) / 1000, 0.2);
  lastTick = now;
  let changed = false;

  for (const [id, player] of players) {
    if (now - player.lastSeen > 90_000) {
      players.delete(id);
      changed = true;
      continue;
    }
    if (!player.alive) continue;

    if (player.destination) {
      const dx = player.destination.x - player.x;
      const dy = player.destination.y - player.y;
      const distance = Math.hypot(dx, dy);
      const step = 170 * delta;
      if (distance <= step) {
        player.x = player.destination.x;
        player.y = player.destination.y;
        player.destination = null;
      } else {
        player.x += dx / distance * step;
        player.y += dy / distance * step;
      }
    } else {
      const bounds = raftBounds();
      player.x = Math.max(raft.x - bounds.x, Math.min(raft.x + bounds.x, player.x + player.input.x * 170 * delta));
      player.y = Math.max(raft.y - bounds.y, Math.min(raft.y + bounds.y, player.y + player.input.y * 170 * delta));
    }
    player.hunger = Math.max(0, player.hunger - 0.11 * delta);
    player.thirst = Math.max(0, player.thirst - 0.17 * delta);
    if (player.hunger === 0 || player.thirst === 0) player.health = Math.max(0, player.health - 1.8 * delta);
    if (player.health === 0) {
      player.alive = false;
      player.input = { x: 0, y: 0 };
      changed = true;
    }
  }

  for (const item of loot) {
    item.x += (raft.x - item.x) * delta * 0.025;
    item.y += (raft.y - item.y) * delta * 0.025;
    item.wobble += delta;
  }

  if (loot.length < 24 + structures.nets * 3 && Math.random() < delta * (0.24 + structures.nets * 0.16)) {
    randomResource();
    changed = true;
  }

  if (structures.purifier) {
    purifierClock += delta;
    if (purifierClock >= 22) {
      purifierClock -= 22;
      stock.water = Math.min(stock.water + 1, 12);
      changed = true;
    }
  }

  if (now - lastBroadcast >= 100 || changed) {
    lastBroadcast = now;
    broadcast();
  }
}, 50);

if (process.env.NODE_ENV !== "production") {
  let reloadTimer;
  const fileWatcher = watch(root, (eventType, filename) => {
    if (!filename || !/\.(html|css|js)$/i.test(String(filename))) return;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      for (const response of reloadClients) response.write("event: reload\ndata: changed\n\n");
    }, 140);
  });
  fileWatcher.on("error", (error) => console.error("Không thể theo dõi tệp để tự tải lại:", error));
}

server.listen(port, "0.0.0.0", () => {
  console.log(`Đảo Sống Còn đang chạy tại http://localhost:${port}`);
});

const canvas = document.querySelector("#ocean");
const ctx = canvas.getContext("2d");
const joinScreen = document.querySelector("#join-screen");
const joinButton = document.querySelector("#start-button");
const nameInput = document.querySelector("#player-name");
const joinError = document.querySelector("#join-error");
const toast = document.querySelector("#toast");
const deathScreen = document.querySelector("#death-screen");
const survivorList = document.querySelector("#player-list");
const center = { x: 1100, y: 700 };
const lootStyles = {
  wood: { color: "#d8a66a", label: "Gỗ" },
  leaves: { color: "#8ce0a7", label: "Lá cọ" },
  scrap: { color: "#d0e1e5", label: "Kim loại" },
  coconut: { color: "#e7c58c", label: "Dừa" },
  water: { color: "#8be4f3", label: "Nước" }
};

let state = null;
let playerId = "";
let eventStream = null;
let active = false;
let width = 0;
let height = 0;
let pixelRatio = 1;
let scale = 1;
let elapsed = 0;
let lastFrame = 0;
let frameDelta = 0;
let toastTimer;
let moveDestination = null;
let cameraMode = "first-person";
let cameraZoom = 1;
let cameraYaw = null;
let pointerGesture = null;
const renderedPlayers = new Map();
const cameraModes = ["first-person", "third-person", "overhead"];
const cameraModeLabels = {
  "first-person": "GÓC NHÌN THỨ NHẤT",
  "third-person": "GÓC NHÌN THỨ BA",
  overhead: "GÓC NHÌN TỪ TRÊN"
};
let avatarRenderer = null;

import("./character3d.js")
  .then(({ createCharacterRenderer }) => {
    avatarRenderer = createCharacterRenderer();
  })
  .catch((error) => console.error("Không thể tải nhân vật 3D:", error));

function drawCharacter3d(player, visual, x, y, spriteWidth, spriteHeight, backView = false) {
  if (!avatarRenderer) return false;
  const sprite = avatarRenderer.getSprite(player, visual, elapsed, backView);
  if (!sprite) return false;
  ctx.drawImage(sprite, x - spriteWidth / 2, y - spriteHeight / 2, spriteWidth, spriteHeight);
  return true;
}

function resize() {
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  scale = Math.min(width / 1450, height / 900, 1.15);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}
updateCameraLabel();

window.addEventListener("resize", resize);
resize();

function localPlayer() {
  return state?.players.find((player) => player.id === playerId);
}

async function postAction(type, extra = {}) {
  if (!playerId) return;
  try {
    const response = await fetch("/api/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: playerId, action: { type, ...extra } })
    });
    const result = await response.json();
    showToast(result.message || result.error, !response.ok);
  } catch {
    showToast("Mất kết nối với phòng chơi.", true);
  }
}

function showToast(message, isError = false) {
  if (!message) return;
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2300);
}

function connect() {
  if (eventStream) eventStream.close();
  eventStream = new EventSource("/api/events");
  eventStream.onopen = () => {
    document.querySelector("#connection-label").textContent = "ĐÃ KẾT NỐI";
  };
  eventStream.onmessage = (event) => {
    state = JSON.parse(event.data);
    if (active && localPlayer()) {
      updateInterface();
    } else if (active) {
      eventStream.close();
      eventStream = null;
      sessionStorage.removeItem("raft-player-id");
      active = false;
      joinButton.disabled = false;
      joinScreen.hidden = false;
      showToast("Phiên chơi đã hết hạn. Hãy tham gia lại nhé.", true);
    }
  };
  eventStream.onerror = () => {
    document.querySelector("#connection-label").textContent = "ĐANG KẾT NỐI LẠI";
  };
}

joinButton.addEventListener("click", async () => {
  joinError.textContent = "";
  joinButton.disabled = true;
  const name = nameInput.value.trim();
  try {
    const response = await fetch("/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Không thể vào phòng lúc này.");
    playerId = result.id;
    sessionStorage.setItem("raft-player-id", playerId);
    state = null;
    active = true;
    joinScreen.hidden = true;
    connect();
    setTimeout(() => {
      if (!state) fetch("/api/state").then((response) => response.json()).then((nextState) => {
        state = nextState;
        updateInterface();
      }).catch(() => showToast("Không thể tải trạng thái phòng.", true));
    }, 1200);
  } catch (error) {
    joinError.textContent = error.message || "Không thể kết nối đến máy chủ.";
    joinButton.disabled = false;
  }
});

playerId = sessionStorage.getItem("raft-player-id") || "";
if (playerId) {
  active = true;
  joinScreen.hidden = true;
  connect();
}

if (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)) {
  const liveReload = new EventSource("/api/reload");
  liveReload.addEventListener("reload", () => window.location.reload());
}

nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinButton.click();
});

document.querySelector("#hook-button").addEventListener("click", () => postAction("hook"));
document.querySelector("#eat-button").addEventListener("click", () => postAction("eat"));
document.querySelector("#drink-button").addEventListener("click", () => postAction("drink"));
document.querySelector("#craft-purifier").addEventListener("click", () => postAction("craft", { item: "purifier" }));
document.querySelector("#craft-net").addEventListener("click", () => postAction("craft", { item: "net" }));
document.querySelector("#upgrade-raft").addEventListener("click", () => postAction("craft", { item: "raft" }));
document.querySelector("#respawn-button").addEventListener("click", () => postAction("respawn"));
document.querySelector("#camera-button").addEventListener("click", () => {
  const index = cameraModes.indexOf(cameraMode);
  setCameraMode(cameraModes[(index + 1) % cameraModes.length]);
});

for (const button of document.querySelectorAll(".panel-toggle")) {
  button.addEventListener("click", () => {
    const panel = document.querySelector(`#${button.dataset.panel}-panel`);
    const open = panel.classList.toggle("is-open");
    button.setAttribute("aria-expanded", String(open));
    button.title = `${open ? "Ẩn" : "Hiện"} bảng ${button.dataset.panel === "character" ? "nhân vật" : "nhiệm vụ"}`;
  });
}

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  if (event.repeat || !active) return;
  if (key === "q" || key === " ") postAction("hook");
  if (key === "e") postAction("eat");
  if (key === "r") postAction("drink");
});

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !active) return;
  pointerGesture = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    dragging: false
  };
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (!pointerGesture || pointerGesture.id !== event.pointerId) return;
  const distance = Math.hypot(event.clientX - pointerGesture.startX, event.clientY - pointerGesture.startY);
  if (!pointerGesture.dragging && distance < 6) return;
  pointerGesture.dragging = true;
  const deltaX = event.clientX - pointerGesture.lastX;
  pointerGesture.lastX = event.clientX;
  if (cameraYaw === null) cameraYaw = getCamera(localPlayer()).facing;
  cameraYaw += deltaX * .006;
});

canvas.addEventListener("pointerup", (event) => {
  if (!pointerGesture || pointerGesture.id !== event.pointerId) return;
  const wasDragging = pointerGesture.dragging;
  pointerGesture = null;
  if (wasDragging) return;
  const player = localPlayer();
  if (!player?.alive || !state) return;
  moveDestination = screenToRaft(event.clientX, event.clientY, player);
  if (moveDestination) postAction("move_to", moveDestination);
});

canvas.addEventListener("pointercancel", () => { pointerGesture = null; });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const zoomStep = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  cameraZoom = Math.max(.65, Math.min(1.7, cameraZoom * zoomStep));
  updateCameraLabel();
}, { passive: false });

function setCameraMode(mode) {
  cameraMode = mode;
  cameraYaw = null;
  updateCameraLabel();
}

function updateCameraLabel() {
  const button = document.querySelector("#camera-button");
  button.querySelector(".camera-mode-label").textContent = cameraModeLabels[cameraMode];
  button.setAttribute("aria-label", `Đổi góc nhìn; hiện tại ${cameraModeLabels[cameraMode]}`);
  button.title = `${cameraModeLabels[cameraMode]} · nhấp để đổi góc`;
}

function screenToRaft(screenX, screenY, player) {
  const raftX = Math.max(150, (state.raft?.width || 720) / 2 - 90);
  const raftY = Math.max(100, (state.raft?.height || 420) / 2 - 70);
  let x;
  let y;
  if (cameraMode === "overhead") {
    const zoomedScale = Math.max(.12, scale * cameraZoom);
    const screenOffsetX = (screenX - width / 2) / zoomedScale;
    const screenOffsetY = (screenY - height / 2) / zoomedScale;
    const yaw = cameraYaw || 0;
    x = center.x + screenOffsetX * Math.cos(yaw) - screenOffsetY * Math.sin(yaw);
    y = center.y + screenOffsetX * Math.sin(yaw) + screenOffsetY * Math.cos(yaw);
  } else {
    const camera = getCamera(player);
    const depth = Math.max(24, Math.min(1400,
      camera.focal * camera.cameraHeight / Math.max(12, screenY - camera.horizon)));
    const lateral = (screenX - width / 2) * depth / camera.focal;
    x = camera.x + lateral * camera.rightX + depth * camera.forwardX;
    y = camera.y + lateral * camera.rightY + depth * camera.forwardY;
  }
  return {
    x: Math.max(center.x - raftX, Math.min(center.x + raftX, x)),
    y: Math.max(center.y - raftY, Math.min(center.y + raftY, y))
  };
}

function updateMovement() {
  if (!active || !moveDestination) return;
  const player = localPlayer();
  if (player && Math.hypot(moveDestination.x - player.x, moveDestination.y - player.y) < 14) {
    moveDestination = null;
  }
}

function updateInterface() {
  if (!state) return;
  const player = localPlayer();
  document.querySelector("#room-count").textContent = `${state.players.length} NHÀ THÁM HIỂM`;
  document.querySelector("#survivor-count").textContent = state.players.length;
  if (!player) return;

  for (const [key, value] of [["health", player.health], ["hunger", player.hunger], ["thirst", player.thirst]]) {
    document.querySelector(`#${key}-value`).textContent = `${Math.ceil(value)}%`;
    document.querySelector(`#${key}-fill`).style.width = `${Math.max(0, value)}%`;
  }
  for (const item of ["wood", "leaves", "scrap", "coconut", "water"]) {
    document.querySelector(`#inv-${item}`).textContent = player.inventory[item] || 0;
  }
  document.querySelector("#inv-stock").textContent = state.stock.water;

  const costs = { purifier: { wood: 5, leaves: 4, scrap: 3 }, net: { wood: 4, leaves: 3, scrap: 1 } };
  document.querySelector("#craft-purifier").disabled = state.structures.purifier ||
    Object.entries(costs.purifier).some(([resource, amount]) => player.inventory[resource] < amount);
  document.querySelector("#craft-net").disabled =
    Object.entries(costs.net).some(([resource, amount]) => player.inventory[resource] < amount);
  const raftLevel = state.raft?.level || 1;
  const raftCosts = { 2: { wood: 12, leaves: 4 }, 3: { wood: 22, scrap: 6 } };
  const nextRaftCost = raftCosts[raftLevel + 1];
  const raftButton = document.querySelector("#upgrade-raft");
  raftButton.disabled = !nextRaftCost ||
    Object.entries(nextRaftCost).some(([resource, amount]) => player.inventory[resource] < amount);
  raftButton.querySelector("small").textContent = nextRaftCost
    ? `Gỗ ${nextRaftCost.wood}${nextRaftCost.leaves ? ` · Lá ${nextRaftCost.leaves}` : ""}${nextRaftCost.scrap ? ` · Kim loại ${nextRaftCost.scrap}` : ""}`
    : "Đã đạt cấp tối đa";
  raftButton.querySelector(".recipe-copy strong").textContent = nextRaftCost
    ? `Nâng bè · Cấp ${raftLevel + 1}`
    : `Bè gỗ · Cấp ${raftLevel} (Tối đa)`;

  const objectiveProgress = Math.min(100, Math.round(
    (Math.min(player.inventory.wood / 5, 1) + Math.min(player.inventory.leaves / 4, 1) +
      Math.min(player.inventory.scrap / 3, 1)) / 3 * 100
  ));
  document.querySelector(".objective-progress span").style.width = `${state.structures.purifier ? 100 : objectiveProgress}%`;
  document.querySelector("#objective-text").textContent = state.structures.purifier
    ? `Máy lọc đang hoạt động · ${state.stock.water} nước ngọt trên bè`
    : `Thu thập vật liệu để chế tạo máy lọc nước · ${objectiveProgress}%`;

  const structures = [];
  structures.push(`Bè gỗ cấp ${raftLevel}`);
  if (state.structures.purifier) structures.push("Máy lọc nước đang lọc");
  if (state.structures.nets) structures.push(`${state.structures.nets} lưới hứng tăng cơ hội tìm vật liệu`);
  document.querySelector("#structure-status").textContent = structures.join(" · ") || "Chưa có công trình trên bè";

  survivorList.replaceChildren();
  for (const other of state.players.slice(0, 8)) {
    const entry = document.createElement("div");
    entry.className = "player-entry";
    const dot = document.createElement("span");
    dot.className = "player-dot";
    dot.style.backgroundColor = other.color;
    const name = document.createElement("span");
    name.textContent = other.name + (other.id === playerId ? " (bạn)" : "");
    const status = document.createElement("small");
    status.textContent = other.alive ? "SỐNG SÓT" : "KIỆT SỨC";
    entry.append(dot, name, status);
    survivorList.append(entry);
  }

  deathScreen.hidden = player.alive;
}

function roundRect(context, x, y, w, h, radius) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
}

function drawOcean() {
  const ocean = ctx.createLinearGradient(0, 0, width * 0.8, height);
  ocean.addColorStop(0, "#3d9b9d");
  ocean.addColorStop(.24, "#21818f");
  ocean.addColorStop(.56, "#126681");
  ocean.addColorStop(.82, "#0b496a");
  ocean.addColorStop(1, "#072f50");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * .43, height * .24, 12, width * .48, height * .43, Math.max(width, height) * .82);
  glow.addColorStop(0, "rgba(174, 237, 211, .2)");
  glow.addColorStop(.28, "rgba(77, 183, 180, .13)");
  glow.addColorStop(.68, "rgba(23, 112, 145, .045)");
  glow.addColorStop(1, "rgba(3, 26, 49, .36)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const sunlight = ctx.createRadialGradient(width * .36, height * .16, 0, width * .36, height * .16, Math.max(width, height) * .68);
  sunlight.addColorStop(0, "rgba(255, 231, 173, .12)");
  sunlight.addColorStop(.22, "rgba(201, 244, 216, .055)");
  sunlight.addColorStop(1, "rgba(201, 244, 216, 0)");
  ctx.fillStyle = sunlight;
  ctx.fillRect(0, 0, width, height);

  for (let layer = 0; layer < 6; layer += 1) {
    const spacing = 32 + layer * 19;
    ctx.beginPath();
    for (let row = 0; row <= height / spacing + 1; row += 1) {
      const y = row * spacing + ((elapsed * (5 + layer * 1.7)) % spacing);
      ctx.moveTo(0, y);
      for (let x = 0; x <= width; x += 22) {
        const wave = Math.sin(x * .009 + row * .73 + elapsed * (.34 + layer * .045)) * (2.1 + layer * .46) +
          Math.sin(x * .021 - row * .41 + elapsed * (.22 + layer * .025)) * 1.15;
        ctx.lineTo(x, y + wave);
      }
    }
    ctx.strokeStyle = `rgba(190, 242, 231, ${.026 + layer * .008})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (let index = 0; index < 54; index += 1) {
    const drift = elapsed * (5 + index % 7);
    const x = ((index * 131.7 + Math.sin(elapsed * .12 + index * 1.7) * 34 - drift) % (width + 100) + width + 100) % (width + 100) - 50;
    const y = (index * 89.3 + Math.sin(elapsed * .19 + index * 2.4) * 19) % (height + 40);
    const length = 9 + (index * 17 % 31);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * .48, y - 2.2, x + length, y + Math.sin(elapsed + index) * 1.4);
    ctx.strokeStyle = `rgba(211, 250, 239, ${.055 + (index % 5) * .018})`;
    ctx.lineWidth = index % 4 === 0 ? 1.7 : 1;
    ctx.stroke();
  }

  for (let index = 0; index < 34; index += 1) {
    const drift = elapsed * (10 + index % 5);
    const x = ((index * 197.3 + Math.sin(elapsed * .17 + index) * 55 - drift) % (width + 120) + width + 120) % (width + 120) - 60;
    const y = (index * 113.1 + Math.cos(elapsed * .11 + index * 1.8) * 32) % (height + 60);
    const shimmer = .5 + .5 * Math.sin(elapsed * 1.7 + index * 2.3);
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + shimmer * 8, 1 + shimmer * 1.2, -.08, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(222, 255, 230, ${.035 + shimmer * .09})`;
    ctx.fill();
  }
}

function drawWorld() {
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-(cameraYaw || 0));
  ctx.scale(scale * cameraZoom, scale * cameraZoom);
  ctx.translate(-center.x, -center.y);

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.scale(1.45, .58);
  const glow = ctx.createRadialGradient(0, 0, 90, 0, 0, 465);
  glow.addColorStop(0, "rgba(179, 241, 211, .16)");
  glow.addColorStop(.55, "rgba(116, 218, 197, .075)");
  glow.addColorStop(1, "rgba(116, 218, 197, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 465, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawIslands();
  drawWake();
  drawLoot();
  drawRaft();
  drawPlayers();
  drawMoveDestination();
  ctx.restore();
}

function drawIsland(x, y, rx, ry, seed) {
  const shore = [];
  const land = [];
  for (let index = 0; index < 40; index += 1) {
    const angle = index / 40 * Math.PI * 2;
    const shape = 1 + Math.sin(angle * 3 + seed) * .09 + Math.cos(angle * 5 - seed * .7) * .055 +
      Math.sin(angle * 7 + seed * 1.3) * .025;
    shore.push({ x: Math.cos(angle) * rx * shape, y: Math.sin(angle) * ry * shape });
    const inner = shape * (.77 + .025 * Math.sin(angle * 4 + seed));
    land.push({ x: Math.cos(angle) * rx * inner, y: Math.sin(angle) * ry * inner });
  }

  const traceCoast = (points) => {
    ctx.beginPath();
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length];
      const midX = (point.x + next.x) / 2;
      const midY = (point.y + next.y) / 2;
      if (index === 0) ctx.moveTo(midX, midY);
      ctx.quadraticCurveTo(point.x, point.y, midX, midY);
    });
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(2, 27, 40, .28)";
  ctx.beginPath();
  ctx.ellipse(6, ry * .35, rx * 1.12, ry * .9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(181, 244, 228, .34)";
  traceCoast(shore);
  ctx.fill();
  const sand = ctx.createLinearGradient(-rx, -ry, rx, ry);
  sand.addColorStop(0, "#e5d39a");
  sand.addColorStop(.55, "#c8bd83");
  sand.addColorStop(1, "#a9ae70");
  ctx.fillStyle = sand;
  traceCoast(land);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * .73, ry * .6, -.12, 0, Math.PI * 2);
  ctx.clip();
  const green = ctx.createLinearGradient(-rx * .3, -ry, rx * .6, ry);
  green.addColorStop(0, "#568b63");
  green.addColorStop(.5, "#3e7856");
  green.addColorStop(1, "#285d4c");
  ctx.fillStyle = green;
  ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
  for (let bush = 0; bush < 9; bush += 1) {
    const angle = bush * 2.399 + seed;
    const bx = Math.cos(angle) * rx * (.16 + (bush % 3) * .13);
    const by = Math.sin(angle) * ry * (.12 + (bush % 4) * .1);
    ctx.fillStyle = bush % 3 === 0 ? "#6d9d65" : "#316b50";
    ctx.beginPath();
    ctx.ellipse(bx, by, 11 + bush % 4 * 3, 6 + bush % 3 * 2, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const palmCount = rx > 170 ? 3 : 2;
  for (let palm = 0; palm < palmCount; palm += 1) {
    const px = (palm - (palmCount - 1) / 2) * rx * .27;
    const py = Math.sin(palm * 4 + seed) * ry * .12;
    const sway = Math.sin(elapsed * .8 + seed + palm) * .045;
    ctx.strokeStyle = "#72563a";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, py + 13);
    ctx.quadraticCurveTo(px - 5, py - 4, px + sway * 65, py - 26);
    ctx.stroke();
    const crownX = px + sway * 65;
    const crownY = py - 26;
    for (let frond = 0; frond < 7; frond += 1) {
      const angle = frond / 7 * Math.PI * 2 + elapsed * .08;
      const length = 20 + (frond % 3) * 4;
      ctx.strokeStyle = frond % 2 ? "#79ad69" : "#90bc70";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.quadraticCurveTo(
        crownX + Math.cos(angle) * length * .53,
        crownY + Math.sin(angle) * length * .45 - 4,
        crownX + Math.cos(angle) * length,
        crownY + Math.sin(angle) * length * .62 + 2
      );
      ctx.stroke();
    }
    ctx.fillStyle = "#587246";
    ctx.beginPath();
    ctx.arc(crownX, crownY, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawIslands() {
  const islands = [
    [-760, -305, 155, 91, 1.2],
    [760, -280, 139, 80, 2.1],
    [-665, 500, 177, 103, 3.4],
    [710, 535, 201, 115, 4.5],
    [15, -615, 172, 100, 5.3]
  ];
  for (const [offsetX, offsetY, radiusX, radiusY, seed] of islands) {
    drawIsland(center.x + offsetX, center.y + offsetY, radiusX, radiusY, seed);
  }
}

function drawWake() {
  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 390 + ((elapsed * 10 + ring * 116) % 350);
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 22, radius, radius * .44, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(206, 245, 231, ${.095 * (1 - (radius - 390) / 1050)})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

function drawLoot() {
  if (!state) return;
  for (const item of state.loot) {
    const style = lootStyles[item.type];
    if (!style) continue;
    const bob = Math.sin(elapsed * 2 + item.wobble) * 4;
    const turn = Math.sin(elapsed * .7 + item.wobble) * .1;
    ctx.save();
    ctx.translate(item.x, item.y + bob);
    ctx.fillStyle = "rgba(2, 23, 39, .3)";
    ctx.beginPath();
    ctx.ellipse(2, 10, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const halo = .5 + .5 * Math.sin(elapsed * 2.4 + item.wobble);
    ctx.fillStyle = `rgba(218, 255, 242, ${.055 + halo * .055})`;
    ctx.beginPath();
    ctx.arc(0, 0, 23 + halo * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(12, 49, 61, .83)";
    ctx.strokeStyle = "rgba(218, 255, 242, .38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 15, turn, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(turn);
    if (item.type === "wood") {
      ctx.fillStyle = "#79573a";
      ctx.beginPath();
      ctx.roundRect(-14, -7, 28, 13, 6);
      ctx.fill();
      ctx.fillStyle = "#c89158";
      ctx.beginPath();
      ctx.roundRect(-12, -8, 24, 11, 5);
      ctx.fill();
      ctx.fillStyle = "#e5bd7c";
      ctx.beginPath();
      ctx.ellipse(10, -2.5, 3.2, 4.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(102, 67, 43, .68)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.quadraticCurveTo(-3, -1, 0, -5);
      ctx.moveTo(-7, 1);
      ctx.lineTo(5, 1);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 235, 187, .72)";
      ctx.fillRect(-8, -6, 12, 1.2);
    } else if (item.type === "leaves") {
      const leaf = (x, y, angle, color) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(232, 255, 198, .78)";
        ctx.lineWidth = .8;
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.lineTo(0, -6);
        ctx.stroke();
        ctx.restore();
      };
      leaf(-5, 1, -.62, "#4d9d67");
      leaf(4, 1, .62, "#86c879");
      leaf(0, -4, 0, "#a2d983");
      ctx.fillStyle = "#e6c77e";
      ctx.beginPath();
      ctx.arc(0, 4, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "scrap") {
      ctx.fillStyle = "#718a8e";
      ctx.strokeStyle = "#d4e4db";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(-6, -10);
      ctx.lineTo(10, -8);
      ctx.lineTo(13, -2);
      ctx.lineTo(8, 8);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-13, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(231, 245, 224, .55)";
      ctx.beginPath();
      ctx.moveTo(-6, -7);
      ctx.lineTo(5, -6);
      ctx.lineTo(-2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#344d56";
      ctx.beginPath();
      ctx.arc(-7, 2, 1.25, 0, Math.PI * 2);
      ctx.arc(7, -2, 1.25, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "coconut") {
      ctx.fillStyle = "#72563a";
      ctx.beginPath();
      ctx.ellipse(0, 1, 10, 9, -.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b9854d";
      ctx.beginPath();
      ctx.ellipse(-1, -1, 8, 7.3, -.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(91, 61, 43, .65)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.quadraticCurveTo(-2, 5, 4, 3);
      ctx.stroke();
      ctx.fillStyle = "#65945b";
      ctx.beginPath();
      ctx.ellipse(2, -8, 2.4, 5.6, .35, 0, Math.PI * 2);
      ctx.ellipse(6, -6, 2, 4.8, .8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 233, 190, .7)";
      ctx.beginPath();
      ctx.ellipse(-4, -4, 2, 1.1, -.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "water") {
      ctx.fillStyle = "rgba(71, 166, 190, .54)";
      ctx.strokeStyle = "#b1f1ec";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(-8, -9, 16, 19, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(224, 255, 238, .65)";
      ctx.beginPath();
      ctx.roundRect(-4, -13, 8, 5, 1.5);
      ctx.fill();
      ctx.fillStyle = "#e2bd73";
      ctx.fillRect(-3, -14, 6, 2);
      ctx.fillStyle = "rgba(230, 255, 239, .72)";
      ctx.beginPath();
      ctx.roundRect(-5, -3, 10, 5, 1.5);
      ctx.fill();
      ctx.fillStyle = "#3689a0";
      ctx.font = "700 5px 'DM Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("H₂O", 0, -.5);
    }
    ctx.restore();
    ctx.fillStyle = `rgba(233, 255, 233, ${.35 + halo * .45})`;
    ctx.beginPath();
    ctx.arc(-12, -11, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawRaft() {
  const rx = center.x;
  const ry = center.y;
  const raftWidth = Math.max(700, (state?.raft?.width || 720) - 20);
  const raftHeight = Math.max(410, (state?.raft?.height || 420) - 10);
  const halfWidth = raftWidth / 2;
  const halfHeight = raftHeight / 2;

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(-.015);
  ctx.fillStyle = "rgba(4, 26, 38, .36)";
  ctx.beginPath();
  ctx.ellipse(6, 35, halfWidth + 15, halfHeight + 27, 0, 0, Math.PI * 2);
  ctx.fill();

  roundRect(ctx, -halfWidth, -halfHeight, raftWidth, raftHeight, 29);
  ctx.fillStyle = "#4a796d";
  ctx.fill();
  ctx.strokeStyle = "#a9b592";
  ctx.lineWidth = 8;
  ctx.stroke();
  roundRect(ctx, -halfWidth + 9, -halfHeight + 9, raftWidth - 18, raftHeight - 18, 23);
  ctx.fillStyle = "#a7794d";
  ctx.fill();

  ctx.save();
  roundRect(ctx, -halfWidth + 10, -halfHeight + 10, raftWidth - 20, raftHeight - 20, 19);
  ctx.clip();
  const rows = Math.ceil(raftHeight / 48);
  for (let row = 0; row < rows; row += 1) {
    const y = -halfHeight + 5 + row * 48;
    for (let x = -halfWidth + 3 + (row % 2) * 4; x < halfWidth; x += 170) {
      const plank = ctx.createLinearGradient(x, y, x + 168, y + 44);
      plank.addColorStop(0, row % 2 ? "#b48759" : "#c29462");
      plank.addColorStop(.48, row % 2 ? "#c39766" : "#d0a16c");
      plank.addColorStop(1, row % 2 ? "#a7794d" : "#b38556");
      roundRect(ctx, x + 2, y + 2, 165, 44, 8);
      ctx.fillStyle = plank;
      ctx.fill();
      ctx.strokeStyle = "rgba(100, 63, 42, .34)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 226, 171, .18)";
      ctx.fillRect(x + 11, y + 5, 140, 1.3);
      ctx.fillStyle = "rgba(91, 57, 39, .38)";
      ctx.beginPath();
      ctx.arc(x + 13, y + 13, 1.7, 0, Math.PI * 2);
      ctx.arc(x + 155, y + 13, 1.7, 0, Math.PI * 2);
      ctx.arc(x + 13, y + 35, 1.7, 0, Math.PI * 2);
      ctx.arc(x + 155, y + 35, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(61, 58, 42, .65)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-halfWidth + 20, -halfHeight + 20, raftWidth - 40, raftHeight - 40, 16);
  ctx.stroke();

  drawBarrel(-282, -130, .76);
  drawBarrel(285, -126, .78);
  drawBarrel(-283, 135, .72);
  drawCrate(-230, 132);
  drawCrate(238, 133);
  if (state?.structures.purifier) drawPurifier(208, -135);
  if (state?.structures.nets) drawNet(-75, 135);
  drawLantern(-306, -170);
  drawLantern(306, 166);
  if ((state?.raft?.level || 1) > 1) {
    drawBarrel(-halfWidth + 48, -halfHeight + 46, .7);
    drawBarrel(halfWidth - 48, -halfHeight + 46, .7);
    drawBarrel(-halfWidth + 48, halfHeight - 46, .7);
    drawBarrel(halfWidth - 48, halfHeight - 46, .7);
  }
  if ((state?.raft?.level || 1) > 2) {
    drawCrate(-halfWidth + 105, -halfHeight + 47);
    drawCrate(halfWidth - 105, -halfHeight + 47);
  }

  ctx.restore();
}

function drawBarrel(x, y, size = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = "rgba(50, 33, 25, .3)";
  ctx.beginPath();
  ctx.ellipse(2, 15, 23, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#875a39";
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a9784b";
  ctx.beginPath();
  ctx.ellipse(0, -3, 17, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#544a3b";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, -7, 18, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 8, 18, 4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(235, 205, 158, .34)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-9, -17);
  ctx.lineTo(-9, 12);
  ctx.stroke();
  ctx.restore();
}

function drawCrate(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.06);
  ctx.fillStyle = "#855a3a";
  ctx.fillRect(-18, -15, 36, 30);
  ctx.strokeStyle = "#d1a26d";
  ctx.lineWidth = 2;
  ctx.strokeRect(-15, -12, 30, 24);
  ctx.beginPath();
  ctx.moveTo(-16, -13);
  ctx.lineTo(16, 13);
  ctx.moveTo(16, -13);
  ctx.lineTo(-16, 13);
  ctx.stroke();
  ctx.restore();
}

function drawPurifier(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(17, 52, 48, .45)";
  ctx.beginPath();
  ctx.ellipse(3, 23, 38, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#574b35";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-17, 12);
  ctx.lineTo(-19, -14);
  ctx.moveTo(17, 12);
  ctx.lineTo(19, -14);
  ctx.stroke();
  ctx.fillStyle = "#cfb282";
  ctx.beginPath();
  ctx.ellipse(0, -13, 29, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75c9bf";
  ctx.beginPath();
  ctx.ellipse(0, -15, 23, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9ce5d2";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, -42);
  ctx.lineTo(19, -42);
  ctx.lineTo(19, -28);
  ctx.stroke();
  ctx.fillStyle = "#cfb282";
  ctx.beginPath();
  ctx.ellipse(19, -26, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNet(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "rgba(229, 206, 155, .77)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-29, -7);
  ctx.quadraticCurveTo(0, 20, 29, -7);
  ctx.stroke();
  for (let strand = -2; strand <= 2; strand += 1) {
    ctx.beginPath();
    ctx.moveTo(strand * 8, -3);
    ctx.lineTo(strand * 12, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLantern(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(250, 193, 105, .11)";
  ctx.beginPath();
  ctx.arc(0, 0, 35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e9c688";
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#735c3c";
  ctx.beginPath();
  ctx.arc(0, 0, 8, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

function drawPlayers() {
  if (!state) return;
  const delta = frameDelta;
  const smoothing = 1 - Math.exp(-delta * 15);
  const visiblePlayers = new Set();
  for (const player of state.players) {
    visiblePlayers.add(player.id);
    const isLocal = player.id === playerId;
    let visual = renderedPlayers.get(player.id);
    if (!visual) {
      visual = {
        x: player.x,
        y: player.y,
        targetX: player.x,
        targetY: player.y,
        targetAt: performance.now(),
        facing: 0,
        desiredFacing: 0,
        movement: 0,
        gait: 0
      };
      renderedPlayers.set(player.id, visual);
    }
    const now = performance.now();
    const targetDx = player.x - visual.targetX;
    const targetDy = player.y - visual.targetY;
    const targetDistance = Math.hypot(targetDx, targetDy);
    if (targetDistance > .15) {
      const sampleTime = Math.max(.05, Math.min((now - visual.targetAt) / 1000, .35));
      visual.movement = Math.min(1, targetDistance / sampleTime / 170);
      visual.targetX = player.x;
      visual.targetY = player.y;
      visual.targetAt = now;
      visual.desiredFacing = Math.atan2(targetDy, targetDx) + Math.PI / 2;
    } else {
      visual.movement += (0 - visual.movement) * (1 - Math.exp(-delta * 7));
    }
    if (visual.movement > .03) {
      let turn = ((visual.desiredFacing - visual.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      visual.facing += turn * (1 - Math.exp(-delta * 10));
    }

    const dx = player.x - visual.x;
    const dy = player.y - visual.y;
    if (Math.hypot(dx, dy) > 180 || !player.alive) {
      visual.x = player.x;
      visual.y = player.y;
    } else {
      visual.x += dx * smoothing;
      visual.y += dy * smoothing;
    }
    const moving = player.alive && visual.movement > .08;
    visual.gait += delta * (moving ? 11 + visual.movement * 4 : 2.2);
    const stride = Math.sin(visual.gait) * visual.movement;
    const bob = Math.sin(visual.gait * 2) * (moving ? 1.3 : .65) +
      Math.sin(elapsed * 2.1 + player.x * .01) * .45;
    const breath = Math.sin(elapsed * 2.8 + player.y * .02) * .45;
    const lean = moving ? -visual.movement * .055 : Math.sin(elapsed * 1.4 + player.x) * .018;

    ctx.save();
    ctx.translate(visual.x, visual.y + bob);
    ctx.fillStyle = "rgba(6, 24, 37, .36)";
    ctx.beginPath();
    ctx.ellipse(2, 13, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isLocal) {
      const pulse = 1 + Math.sin(elapsed * 2.8) * .08;
      ctx.strokeStyle = "rgba(134, 255, 220, .5)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 7, 21 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!player.alive) {
      ctx.globalAlpha = .45;
      ctx.rotate(-.72);
    }
    ctx.rotate(visual.facing);
    ctx.rotate(lean);

    if (!avatarRenderer) {
    const jacket = ctx.createLinearGradient(-11, -7, 11, 8);
    jacket.addColorStop(0, "#e5f7df");
    jacket.addColorStop(.19, player.color || "#56b69d");
    jacket.addColorStop(.72, player.color || "#56b69d");
    jacket.addColorStop(1, "#276c70");

    // A compact explorer silhouette keeps the face and gear readable at game scale.
    ctx.fillStyle = "#34484a";
    ctx.beginPath();
    ctx.roundRect(7, -5, 12, 17, 4);
    ctx.fill();
    ctx.fillStyle = "#dcae67";
    ctx.beginPath();
    ctx.roundRect(10, -1, 7, 3, 1.5);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 225, 160, .78)";
    ctx.beginPath();
    ctx.arc(13, -3, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#32434a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-4, 5);
    ctx.lineTo(-5 - stride * 3, 10);
    ctx.lineTo(-5 + stride * 4, 14);
    ctx.moveTo(4, 5);
    ctx.lineTo(5 + stride * 3, 10);
    ctx.lineTo(5 - stride * 4, 14);
    ctx.stroke();
    ctx.strokeStyle = "#d8edf0";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-5 + stride * 4, 14);
    ctx.lineTo(-8 + stride * 4, 14);
    ctx.moveTo(5 - stride * 4, 14);
    ctx.lineTo(8 - stride * 4, 14);
    ctx.stroke();

    ctx.strokeStyle = "#34464d";
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-8, -4 + breath);
    ctx.lineTo(-12 + stride * 3, 1);
    ctx.lineTo(-11 + stride * 4, 5);
    ctx.moveTo(8, -4 + breath);
    ctx.lineTo(12 - stride * 3, 1);
    ctx.lineTo(11 - stride * 4, 5);
    ctx.stroke();
    ctx.fillStyle = "#efbd91";
    ctx.beginPath();
    ctx.arc(-11 + stride * 4, 5, 2.5, 0, Math.PI * 2);
    ctx.arc(11 - stride * 4, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(236, 252, 240, .7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-10, -3 + breath);
    ctx.lineTo(-12 + stride * 3, 1);
    ctx.moveTo(10, -3 + breath);
    ctx.lineTo(12 - stride * 3, 1);
    ctx.stroke();

    ctx.fillStyle = "#e7bb91";
    ctx.beginPath();
    ctx.ellipse(0, 1 + breath, 9.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.moveTo(-8, -7 + breath);
    ctx.quadraticCurveTo(-10, -5, -10, 1);
    ctx.lineTo(-8, 8);
    ctx.quadraticCurveTo(0, 12, 8, 8);
    ctx.lineTo(10, 1);
    ctx.quadraticCurveTo(10, -5, 8, -7 + breath);
    ctx.quadraticCurveTo(0, -11 + breath, -8, -7 + breath);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 255, 244, .45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7, -5 + breath);
    ctx.quadraticCurveTo(-4, -2, -4, 3);
    ctx.moveTo(7, -5 + breath);
    ctx.quadraticCurveTo(4, -2, 4, 3);
    ctx.moveTo(0, -4 + breath);
    ctx.lineTo(0, 7);
    ctx.stroke();

    ctx.fillStyle = "#f3a56f";
    ctx.beginPath();
    ctx.moveTo(-6, -7 + breath);
    ctx.lineTo(0, -3 + breath);
    ctx.lineTo(6, -7 + breath);
    ctx.lineTo(4, -1 + breath);
    ctx.lineTo(0, 1 + breath);
    ctx.lineTo(-4, -1 + breath);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 226, 182, .9)";
    ctx.beginPath();
    ctx.roundRect(-7, 4, 5, 4, 1);
    ctx.roundRect(2, 4, 5, 4, 1);
    ctx.fill();
    ctx.strokeStyle = "rgba(54, 75, 67, .7)";
    ctx.lineWidth = .8;
    ctx.strokeRect(-7, 4, 5, 4);
    ctx.strokeRect(2, 4, 5, 4);

    ctx.fillStyle = "#efbd91";
    ctx.beginPath();
    ctx.ellipse(0, -14, 7.4, 8.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3b322f";
    ctx.beginPath();
    ctx.moveTo(-7, -16);
    ctx.quadraticCurveTo(-8, -24, 0, -23);
    ctx.quadraticCurveTo(8, -23, 7, -15);
    ctx.lineTo(5, -12);
    ctx.quadraticCurveTo(2, -18, 0, -17);
    ctx.quadraticCurveTo(-4, -17, -6, -12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f1c36f";
    ctx.beginPath();
    ctx.ellipse(0, -21, 8.6, 3.1, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#62c4b1";
    ctx.beginPath();
    ctx.roundRect(-5.4, -27, 10.8, 6, 3);
    ctx.fill();
    ctx.strokeStyle = "rgba(241, 252, 226, .75)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -25);
    ctx.lineTo(4, -25);
    ctx.stroke();
    const blink = elapsed % 4.2 < .13;
    ctx.strokeStyle = "#51403b";
    ctx.fillStyle = "#293941";
    ctx.lineWidth = 1.15;
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(-3.8, -14);
      ctx.lineTo(-1.6, -14);
      ctx.moveTo(1.6, -14);
      ctx.lineTo(3.8, -14);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-2.7, -14, .8, 0, Math.PI * 2);
      ctx.arc(2.7, -14, .8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(128, 69, 58, .7)";
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(-1.5, -10.7);
    ctx.quadraticCurveTo(0, -9.8, 1.5, -10.7);
    ctx.stroke();
    }

    ctx.restore();
    const nameWidth = Math.max(50, player.name.length * 6 + 17);
    roundRect(ctx, visual.x - nameWidth / 2, visual.y - 51, nameWidth, 18, 7);
    ctx.fillStyle = isLocal ? "rgba(9, 47, 53, .9)" : "rgba(8, 32, 46, .82)";
    ctx.fill();
    ctx.strokeStyle = isLocal ? "rgba(122, 234, 200, .42)" : "rgba(218, 241, 249, .15)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#eaf7f7";
    ctx.font = "600 9px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(player.name, visual.x, visual.y - 42);
  }
  for (const playerKey of renderedPlayers.keys()) {
    if (!visiblePlayers.has(playerKey)) renderedPlayers.delete(playerKey);
  }
}

function getCamera(player) {
  const visual = renderedPlayers.get(player?.id);
  const playerFacing = visual?.facing || 0;
  const facing = cameraYaw ?? playerFacing;
  const cameraDistance = cameraMode === "third-person" ? 240 / cameraZoom : 0;
  const cameraHeight = cameraMode === "third-person" ? 118 / cameraZoom : 48;
  return {
    x: (visual?.x ?? player?.x ?? center.x) - Math.sin(facing) * cameraDistance,
    y: (visual?.y ?? player?.y ?? center.y) + Math.cos(facing) * cameraDistance,
    facing,
    forwardX: Math.sin(facing),
    forwardY: -Math.cos(facing),
    rightX: Math.cos(facing),
    rightY: Math.sin(facing),
    focal: Math.min(width, height) * 1.18 * cameraZoom,
    horizon: height * .37,
    cameraHeight
  };
}

function updateCameraPlayers() {
  if (!state) return;
  const now = performance.now();
  const smoothing = 1 - Math.exp(-frameDelta * 15);
  const visiblePlayers = new Set();
  for (const player of state.players) {
    visiblePlayers.add(player.id);
    let visual = renderedPlayers.get(player.id);
    if (!visual) {
      visual = {
        x: player.x, y: player.y, targetX: player.x, targetY: player.y,
        targetAt: now, facing: 0, desiredFacing: 0, movement: 0
      };
      renderedPlayers.set(player.id, visual);
    }

    const dx = player.x - visual.targetX;
    const dy = player.y - visual.targetY;
    const distance = Math.hypot(dx, dy);
    if (distance > .15) {
      const sampleTime = Math.max(.05, Math.min((now - visual.targetAt) / 1000, .35));
      visual.movement = Math.min(1, distance / sampleTime / 170);
      visual.targetX = player.x;
      visual.targetY = player.y;
      visual.targetAt = now;
      visual.desiredFacing = Math.atan2(dy, dx) + Math.PI / 2;
    } else {
      visual.movement += (0 - visual.movement) * (1 - Math.exp(-frameDelta * 7));
    }
    if (visual.movement > .03) {
      const turn = ((visual.desiredFacing - visual.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      visual.facing += turn * (1 - Math.exp(-frameDelta * 10));
    }

    if (Math.hypot(player.x - visual.x, player.y - visual.y) > 180 || !player.alive) {
      visual.x = player.x;
      visual.y = player.y;
    } else {
      visual.x += (player.x - visual.x) * smoothing;
      visual.y += (player.y - visual.y) * smoothing;
    }
  }
  for (const playerKey of renderedPlayers.keys()) {
    if (!visiblePlayers.has(playerKey)) renderedPlayers.delete(playerKey);
  }
}

function cameraPoint(camera, x, y) {
  const dx = x - camera.x;
  const dy = y - camera.y;
  return {
    lateral: dx * camera.rightX + dy * camera.rightY,
    depth: dx * camera.forwardX + dy * camera.forwardY
  };
}

function projectCameraPoint(camera, lateral, depth, objectHeight = 0) {
  const safeDepth = Math.max(12, depth);
  const perspective = camera.focal / safeDepth;
  return {
    x: width / 2 + lateral * perspective,
    y: camera.horizon + (camera.cameraHeight - objectHeight) * perspective,
    perspective
  };
}

function projectWorldPoint(camera, x, y, objectHeight = 0) {
  const point = cameraPoint(camera, x, y);
  return { ...projectCameraPoint(camera, point.lateral, point.depth, objectHeight), ...point };
}

function drawFirstPersonWater(camera) {
  const sky = ctx.createLinearGradient(0, 0, 0, camera.horizon + 35);
  sky.addColorStop(0, "#83c6cc");
  sky.addColorStop(.48, "#d4d7b4");
  sky.addColorStop(.82, "#f2d9a0");
  sky.addColorStop(1, "#8bc4bb");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, camera.horizon + 40);

  const sea = ctx.createLinearGradient(0, camera.horizon, 0, height);
  sea.addColorStop(0, "#45a4a4");
  sea.addColorStop(.12, "#278b98");
  sea.addColorStop(.48, "#12657e");
  sea.addColorStop(1, "#082b49");
  ctx.fillStyle = sea;
  ctx.fillRect(0, camera.horizon, width, height - camera.horizon);

  const horizonGlow = ctx.createRadialGradient(width * .53, camera.horizon, 0, width * .53, camera.horizon, width * .65);
  horizonGlow.addColorStop(0, "rgba(255, 226, 164, .25)");
  horizonGlow.addColorStop(.28, "rgba(196, 243, 220, .11)");
  horizonGlow.addColorStop(1, "rgba(196, 243, 220, 0)");
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, camera.horizon - 60, width, height - camera.horizon + 60);

  const focalHeight = camera.focal * camera.cameraHeight;
  for (let index = 0; index < 38; index += 1) {
    const depth = 32 * Math.pow(1.19, index);
    const y = camera.horizon + focalHeight / depth;
    if (y < camera.horizon || y > height + 12) continue;
    const amplitude = Math.min(7, 1 + focalHeight / depth * .009);
    ctx.beginPath();
    for (let segment = 0; segment <= 24; segment += 1) {
      const x = segment / 24 * width;
      const wave = Math.sin(segment * .8 + index * 1.7 + elapsed * (.55 + index * .008)) * amplitude +
        Math.sin(segment * .27 - index + elapsed * .32) * amplitude * .38;
      if (segment === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.strokeStyle = `rgba(218, 255, 238, ${Math.max(.018, .12 - index * .0024)})`;
    ctx.lineWidth = index < 8 ? 1.4 : 1;
    ctx.stroke();
  }

  for (let index = 0; index < 76; index += 1) {
    const depth = 45 + (index * 197 % 1550);
    const lateral = ((((index * 127 + elapsed * (8 + index % 9)) % 2100) - 1050) / 1050) * depth * .72;
    const point = projectCameraPoint(camera, lateral, depth);
    if (point.x < -30 || point.x > width + 30 || point.y < camera.horizon || point.y > height) continue;
    const shimmer = .5 + .5 * Math.sin(elapsed * 1.9 + index * 2.3);
    const length = Math.min(36, 3 + point.perspective * (8 + index % 7));
    ctx.beginPath();
    ctx.moveTo(point.x - length / 2, point.y);
    ctx.quadraticCurveTo(point.x, point.y - 1 - shimmer * 2, point.x + length / 2, point.y + .5);
    ctx.strokeStyle = `rgba(229, 255, 233, ${.06 + shimmer * .14})`;
    ctx.lineWidth = Math.min(2.2, .5 + point.perspective * 1.2);
    ctx.stroke();
  }
}

function drawIslandPerspective(camera, island) {
  const [x, y, radiusX, radiusY, seed] = island;
  const point = projectWorldPoint(camera, center.x + x, center.y + y);
  if (point.depth < 120 || point.depth > 2600 || point.x < -radiusX || point.x > width + radiusX) return;
  const islandWidth = Math.min(width * .72, radiusX * 2.2 * point.perspective);
  const islandHeight = Math.max(7, radiusY * 1.35 * point.perspective);
  const baseY = point.y + islandHeight * .42;
  if (baseY < camera.horizon - 5 || baseY > height) return;

  ctx.save();
  ctx.globalAlpha = Math.min(1, point.perspective * 3.8);
  ctx.fillStyle = "rgba(24, 97, 102, .52)";
  ctx.beginPath();
  ctx.ellipse(point.x, baseY + islandHeight * .23, islandWidth * .66, islandHeight * .28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d8ca91";
  ctx.beginPath();
  ctx.ellipse(point.x, baseY, islandWidth * .56, islandHeight * .38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#55835d";
  ctx.beginPath();
  ctx.ellipse(point.x, baseY - islandHeight * .12, islandWidth * .47, islandHeight * .4, -.04, Math.PI, Math.PI * 2);
  ctx.lineTo(point.x + islandWidth * .47, baseY);
  ctx.ellipse(point.x, baseY, islandWidth * .47, islandHeight * .25, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  const palms = point.perspective > .2 ? 3 : 2;
  for (let palm = 0; palm < palms; palm += 1) {
    const palmX = point.x + (palm - (palms - 1) / 2) * islandWidth * .2;
    const palmY = baseY - islandHeight * (.32 + .05 * Math.sin(seed + palm));
    const trunkHeight = Math.max(5, islandHeight * .48);
    ctx.strokeStyle = "#69513a";
    ctx.lineWidth = Math.max(1, 2.5 * point.perspective);
    ctx.beginPath();
    ctx.moveTo(palmX, palmY);
    ctx.quadraticCurveTo(palmX - trunkHeight * .12, palmY - trunkHeight * .48, palmX + trunkHeight * .06, palmY - trunkHeight);
    ctx.stroke();
    const crownX = palmX + trunkHeight * .06;
    const crownY = palmY - trunkHeight;
    ctx.strokeStyle = "#80a966";
    ctx.lineWidth = Math.max(1, 2 * point.perspective);
    for (let frond = 0; frond < 5; frond += 1) {
      const angle = frond / 5 * Math.PI * 2 + elapsed * .04;
      ctx.beginPath();
      ctx.moveTo(crownX, crownY);
      ctx.quadraticCurveTo(crownX + Math.cos(angle) * trunkHeight * .3, crownY + Math.sin(angle) * trunkHeight * .14,
        crownX + Math.cos(angle) * trunkHeight * .52, crownY + Math.sin(angle) * trunkHeight * .25);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFirstPersonIslands(camera) {
  const islands = [
    [-1420, -820, 155, 91, 1.2],
    [1580, -1080, 139, 80, 2.1],
    [-1540, 980, 177, 103, 3.4],
    [1460, 1320, 201, 115, 4.5],
    [15, -1680, 172, 100, 5.3]
  ];
  for (const island of islands) drawIslandPerspective(camera, island);
}

function clipNearPlane(points, near = 20) {
  const clipped = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const previous = points[(index + points.length - 1) % points.length];
    const currentInside = current.depth >= near;
    const previousInside = previous.depth >= near;
    if (currentInside !== previousInside) {
      const mix = (near - previous.depth) / (current.depth - previous.depth);
      clipped.push({
        lateral: previous.lateral + (current.lateral - previous.lateral) * mix,
        depth: near
      });
    }
    if (currentInside) clipped.push(current);
  }
  return clipped;
}

function drawDeckPolygon(camera, corners, fill, stroke = "rgba(74, 47, 32, .46)") {
  const visible = clipNearPlane(corners.map(([x, y]) => cameraPoint(camera, x, y)));
  if (visible.length < 3) return;
  const projected = visible.map((point) => projectCameraPoint(camera, point.lateral, point.depth));
  ctx.beginPath();
  projected.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawFirstPersonRaft(camera) {
  if (!state?.raft) return;
  const halfWidth = state.raft.width / 2 - 10;
  const halfHeight = state.raft.height / 2 - 8;
  const stepX = 120;
  const stepY = 48;
  const columns = Math.ceil(halfWidth * 2 / stepX);
  const rows = Math.ceil(halfHeight * 2 / stepY);
  const planks = [];

  for (let row = 0; row < rows; row += 1) {
    const y1 = -halfHeight + row * stepY;
    const y2 = Math.min(halfHeight, y1 + stepY - 2);
    for (let column = 0; column < columns; column += 1) {
      const x1 = -halfWidth + column * stepX;
      const x2 = Math.min(halfWidth, x1 + stepX - 2);
      const corners = [
        [center.x + x1, center.y + y1],
        [center.x + x2, center.y + y1],
        [center.x + x2, center.y + y2],
        [center.x + x1, center.y + y2]
      ];
      const depth = corners.reduce((sum, [x, y]) => sum + cameraPoint(camera, x, y).depth, 0) / 4;
      if (depth > 20) planks.push({ corners, depth, row, column });
    }
  }
  planks.sort((a, b) => b.depth - a.depth);
  for (const plank of planks) {
    const shade = (plank.row + plank.column) % 3;
    drawDeckPolygon(camera, plank.corners,
      shade === 0 ? "#b98452" : shade === 1 ? "#ca965e" : "#b98a59");
  }

  const rail = [
    [-halfWidth, -halfHeight], [halfWidth, -halfHeight],
    [halfWidth, halfHeight], [-halfWidth, halfHeight]
  ].map(([x, y]) => [center.x + x, center.y + y]);
  for (let index = 0; index < rail.length; index += 1) {
    let a = cameraPoint(camera, ...rail[index]);
    let b = cameraPoint(camera, ...rail[(index + 1) % rail.length]);
    if (a.depth < 20 && b.depth < 20) continue;
    if (a.depth < 20) {
      const mix = (20 - a.depth) / (b.depth - a.depth);
      a = { lateral: a.lateral + (b.lateral - a.lateral) * mix, depth: 20 };
    }
    if (b.depth < 20) {
      const mix = (20 - b.depth) / (a.depth - b.depth);
      b = { lateral: b.lateral + (a.lateral - b.lateral) * mix, depth: 20 };
    }
    const p1 = projectCameraPoint(camera, a.lateral, a.depth);
    const p2 = projectCameraPoint(camera, b.lateral, b.depth);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.strokeStyle = "#5f7969";
    ctx.lineWidth = Math.max(2, Math.min(12, p1.perspective * 7));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y - 2);
    ctx.lineTo(p2.x, p2.y - 2);
    ctx.strokeStyle = "rgba(224, 215, 164, .82)";
    ctx.lineWidth = Math.max(1, Math.min(5, p1.perspective * 3));
    ctx.stroke();
  }
}

function drawFirstPersonRaftProps(camera) {
  const props = [
    { type: "barrel", x: -282, y: -130, size: .76 },
    { type: "barrel", x: 285, y: -126, size: .78 },
    { type: "barrel", x: -283, y: 135, size: .72 },
    { type: "crate", x: -230, y: 132 },
    { type: "crate", x: 238, y: 133 },
    { type: "lantern", x: -306, y: -170 },
    { type: "lantern", x: 306, y: 166 }
  ];
  if (state?.structures.purifier) props.push({ type: "purifier", x: 208, y: -135 });
  if (state?.structures.nets) props.push({ type: "net", x: -75, y: 135 });
  if ((state?.raft?.level || 1) > 1) {
    const x = state.raft.width / 2 - 58;
    const y = state.raft.height / 2 - 54;
    props.push(
      { type: "barrel", x: -x, y: -y, size: .7 },
      { type: "barrel", x, y: -y, size: .7 },
      { type: "barrel", x: -x, y, size: .7 },
      { type: "barrel", x, y, size: .7 }
    );
  }
  for (const prop of props) {
    const point = projectWorldPoint(camera, center.x + prop.x, center.y + prop.y, 13);
    if (point.depth < 34 || point.depth > 900 || point.x < -80 || point.x > width + 80) continue;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(Math.min(.85, point.perspective * 48), Math.min(.85, point.perspective * 48));
    if (prop.type === "barrel") drawBarrel(0, 0, prop.size);
    if (prop.type === "crate") drawCrate(0, 0);
    if (prop.type === "purifier") drawPurifier(0, 0);
    if (prop.type === "net") drawNet(0, 0);
    if (prop.type === "lantern") drawLantern(0, 0);
    ctx.restore();
  }
}

function drawFirstPersonLoot(camera) {
  if (!state) return;
  const items = state.loot.map((item) => ({
    item,
    point: projectWorldPoint(camera, item.x, item.y,
      8 + Math.sin(elapsed * 2 + item.wobble) * 2)
  })).filter(({ point }) => point.depth > 28 && point.depth < 1600 &&
    point.x > -70 && point.x < width + 70 && point.y > camera.horizon && point.y < height + 50);
  items.sort((a, b) => b.point.depth - a.point.depth);
  for (const { item, point } of items) {
    const style = lootStyles[item.type];
    const size = Math.max(5, Math.min(45, point.perspective * 26));
    const pulse = .5 + .5 * Math.sin(elapsed * 2.5 + item.wobble);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.fillStyle = `rgba(219, 255, 242, ${.12 + pulse * .12})`;
    ctx.beginPath();
    ctx.ellipse(0, size * .42, size * .8, size * .2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.color;
    ctx.shadowColor = style.color;
    ctx.shadowBlur = Math.min(18, size * .8);
    if (item.type === "wood") {
      ctx.translate(0, -size * .14);
      ctx.rotate(Math.sin(elapsed + item.wobble) * .14);
      ctx.fillStyle = "#9c6c40";
      ctx.beginPath();
      ctx.roundRect(-size * .75, -size * .2, size * 1.5, size * .4, size * .16);
      ctx.fill();
      ctx.fillStyle = "#d3a66c";
      ctx.fillRect(-size * .58, -size * .18, size * 1.12, size * .1);
    } else if (item.type === "leaves") {
      for (let leaf = 0; leaf < 3; leaf += 1) {
        ctx.save();
        ctx.rotate((leaf - 1) * .7);
        ctx.fillStyle = leaf % 2 ? "#79c98a" : "#a5df92";
        ctx.beginPath();
        ctx.ellipse(0, -size * .22, size * .16, size * .44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (item.type === "coconut") {
      ctx.fillStyle = "#966b43";
      ctx.beginPath();
      ctx.ellipse(0, 0, size * .4, size * .34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#77a965";
      ctx.beginPath();
      ctx.ellipse(size * .12, -size * .36, size * .1, size * .24, .45, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.type === "scrap") {
      ctx.fillStyle = "#9eb2b4";
      ctx.beginPath();
      ctx.moveTo(-size * .4, -size * .28);
      ctx.lineTo(size * .24, -size * .4);
      ctx.lineTo(size * .44, size * .12);
      ctx.lineTo(size * .12, size * .38);
      ctx.lineTo(-size * .4, size * .2);
      ctx.closePath();
      ctx.fill();
    } else if (item.type === "water") {
      ctx.fillStyle = "rgba(109, 211, 221, .84)";
      ctx.strokeStyle = "#d2fff1";
      ctx.lineWidth = Math.max(1, size * .07);
      ctx.beginPath();
      ctx.roundRect(-size * .24, -size * .43, size * .48, size * .82, size * .1);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e9c983";
      ctx.fillRect(-size * .13, -size * .52, size * .26, size * .12);
    }
    ctx.restore();
  }
}

function drawFirstPersonSurvivors(camera) {
  if (!state) return;
  for (const player of state.players) {
    if (player.id === playerId || !player.alive) continue;
    const visual = renderedPlayers.get(player.id);
    if (!visual) continue;
    const point = projectWorldPoint(camera, visual.x, visual.y, 34);
    if (point.depth < 30 || point.depth > 900 || point.x < -60 || point.x > width + 60) continue;
    const size = Math.max(4, Math.min(35, point.perspective * 31));
    ctx.save();
    ctx.translate(point.x, point.y);
    if (!drawCharacter3d(player, visual, 0, 0, size * .72, size * 1.2)) {
    ctx.fillStyle = player.color || "#56b69d";
    ctx.beginPath();
    ctx.ellipse(0, size * .3, size * .22, size * .36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#edbd91";
    ctx.beginPath();
    ctx.arc(0, -size * .18, size * .17, 0, Math.PI * 2);
    ctx.fill();
    }
    if (size > 9) {
      ctx.fillStyle = "rgba(8, 32, 46, .74)";
      roundRect(ctx, -size, -size * .78, size * 2, size * .38, size * .12);
      ctx.fill();
      ctx.fillStyle = "#eff8ff";
      ctx.font = `${Math.max(7, size * .24)}px 'DM Sans', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(player.name, 0, -size * .59);
    }
    ctx.restore();
  }
}

function drawThirdPersonSelf(camera) {
  const player = localPlayer();
  const visual = renderedPlayers.get(playerId);
  if (!player || !visual || !player.alive) return;
  const point = projectWorldPoint(camera, visual.x, visual.y, 37);
  if (point.depth < 24 || point.depth > 800 || point.x < -90 || point.x > width + 90) return;
  const size = Math.max(12, Math.min(115, point.perspective * 92));
  const step = Math.sin(elapsed * (visual.movement > .08 ? 13 : 2.4)) * visual.movement;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.fillStyle = "rgba(12, 31, 35, .38)";
  ctx.beginPath();
  ctx.ellipse(0, size * .72, size * .38, size * .12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (drawCharacter3d(player, visual, 0, size * .12, size * .9, size * 1.12, true)) {
    ctx.fillStyle = "rgba(7, 32, 45, .84)";
    roundRect(ctx, -size * .75, -size * .99, size * 1.5, size * .3, size * .1);
    ctx.fill();
    ctx.fillStyle = "#eff8ff";
    ctx.font = `600 ${Math.max(8, size * .2)}px 'DM Sans', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(player.name, 0, -size * .84);
    ctx.restore();
    return;
  }

  ctx.strokeStyle = "#34464d";
  ctx.lineWidth = Math.max(2, size * .1);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-size * .12, size * .42);
  ctx.lineTo(-size * (.14 + step * .05), size * .65);
  ctx.moveTo(size * .12, size * .42);
  ctx.lineTo(size * (.14 - step * .05), size * .65);
  ctx.stroke();
  ctx.fillStyle = "#dbeef0";
  ctx.beginPath();
  ctx.ellipse(-size * (.14 + step * .05), size * .67, size * .11, size * .055, 0, 0, Math.PI * 2);
  ctx.ellipse(size * (.14 - step * .05), size * .67, size * .11, size * .055, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#34484a";
  ctx.beginPath();
  ctx.roundRect(size * .14, size * .05, size * .18, size * .43, size * .055);
  ctx.fill();
  ctx.fillStyle = "#d7a364";
  ctx.fillRect(size * .18, size * .16, size * .1, size * .05);

  const jacket = ctx.createLinearGradient(-size * .3, 0, size * .3, size * .5);
  jacket.addColorStop(0, "#d5ead2");
  jacket.addColorStop(.24, player.color || "#56b69d");
  jacket.addColorStop(1, "#276c70");
  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.moveTo(-size * .28, size * .02);
  ctx.quadraticCurveTo(0, -size * .08, size * .28, size * .02);
  ctx.lineTo(size * .24, size * .47);
  ctx.quadraticCurveTo(0, size * .57, -size * .24, size * .47);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f3a56f";
  ctx.beginPath();
  ctx.moveTo(-size * .12, size * .01);
  ctx.lineTo(0, size * .12);
  ctx.lineTo(size * .12, size * .01);
  ctx.lineTo(size * .06, size * .2);
  ctx.lineTo(0, size * .25);
  ctx.lineTo(-size * .06, size * .2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 255, 244, .58)";
  ctx.lineWidth = Math.max(1, size * .018);
  ctx.beginPath();
  ctx.moveTo(0, size * .16);
  ctx.lineTo(0, size * .45);
  ctx.stroke();

  ctx.strokeStyle = "#34464d";
  ctx.lineWidth = Math.max(2, size * .09);
  ctx.beginPath();
  ctx.moveTo(-size * .24, size * .07);
  ctx.lineTo(-size * .37, size * (.29 + step * .04));
  ctx.moveTo(size * .24, size * .07);
  ctx.lineTo(size * .37, size * (.29 - step * .04));
  ctx.stroke();
  ctx.fillStyle = "#efbd91";
  ctx.beginPath();
  ctx.arc(-size * .37, size * (.31 + step * .04), size * .07, 0, Math.PI * 2);
  ctx.arc(size * .37, size * (.31 - step * .04), size * .07, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#efbd91";
  ctx.beginPath();
  ctx.arc(0, -size * .16, size * .18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#383431";
  ctx.beginPath();
  ctx.arc(0, -size * .2, size * .18, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f1c36f";
  ctx.beginPath();
  ctx.ellipse(0, -size * .28, size * .22, size * .07, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#62c4b1";
  ctx.beginPath();
  ctx.roundRect(-size * .14, -size * .4, size * .28, size * .13, size * .06);
  ctx.fill();

  ctx.fillStyle = "rgba(7, 32, 45, .8)";
  roundRect(ctx, -size * .75, -size * .57, size * 1.5, size * .3, size * .1);
  ctx.fill();
  ctx.fillStyle = "#eff8ff";
  ctx.font = `600 ${Math.max(8, size * .2)}px 'DM Sans', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(player.name, 0, -size * .42);
  ctx.restore();
}

function drawFirstPersonArms(camera) {
  const movement = renderedPlayers.get(playerId)?.movement || 0;
  const sway = Math.sin(elapsed * (movement ? 11 : 2.4)) * (movement ? 12 : 3);
  const bob = Math.sin(elapsed * (movement ? 22 : 2.4)) * (movement ? 7 : 2);

  ctx.save();
  ctx.fillStyle = "rgba(3, 21, 33, .2)";
  ctx.beginPath();
  ctx.ellipse(width * .78, height * 1.02, width * .24, height * .1, -.14, 0, Math.PI * 2);
  ctx.fill();

  const leftSleeve = ctx.createLinearGradient(width * .14, height, width * .47, height * .75);
  leftSleeve.addColorStop(0, "#153e4c");
  leftSleeve.addColorStop(.58, "#297c79");
  leftSleeve.addColorStop(1, "#68b39a");
  ctx.fillStyle = leftSleeve;
  ctx.beginPath();
  ctx.moveTo(-width * .04, height * 1.02);
  ctx.lineTo(width * .23, height * 1.02);
  ctx.lineTo(width * .43 + sway * .15, height * .88 + bob);
  ctx.lineTo(width * .38 + sway * .12, height * .8 + bob);
  ctx.lineTo(width * .27, height * .85);
  ctx.lineTo(width * .12, height * .9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(183, 226, 196, .7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width * .26, height * .87);
  ctx.quadraticCurveTo(width * .31, height * .9, width * .37, height * .86);
  ctx.stroke();

  const rightSleeve = ctx.createLinearGradient(width * .7, height * .7, width, height);
  rightSleeve.addColorStop(0, "#74bca0");
  rightSleeve.addColorStop(.42, "#277b78");
  rightSleeve.addColorStop(1, "#123a4a");
  ctx.fillStyle = rightSleeve;
  ctx.beginPath();
  ctx.moveTo(width * .69, height * .81 + bob);
  ctx.lineTo(width * .76, height * .76 + bob);
  ctx.lineTo(width * .89, height * .82);
  ctx.lineTo(width * 1.04, height * .88);
  ctx.lineTo(width * 1.04, height * 1.03);
  ctx.lineTo(width * .79, height * 1.03);
  ctx.lineTo(width * .67 + sway * .12, height * .9 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(194, 232, 199, .72)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width * .72, height * .83);
  ctx.quadraticCurveTo(width * .77, height * .86, width * .83, height * .83);
  ctx.stroke();

  ctx.strokeStyle = "#76583b";
  ctx.lineWidth = Math.max(5, width * .009);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(width * .79, height * .9 + bob);
  ctx.lineTo(width * .66 + sway * .16, height * .68 + bob);
  ctx.lineTo(width * .53 + sway * .12, height * .54 + bob);
  ctx.stroke();
  ctx.strokeStyle = "rgba(231, 195, 129, .75)";
  ctx.lineWidth = Math.max(2, width * .0025);
  ctx.beginPath();
  ctx.moveTo(width * .78, height * .89 + bob);
  ctx.lineTo(width * .65 + sway * .16, height * .68 + bob);
  ctx.stroke();

  ctx.strokeStyle = "#e7b58b";
  ctx.lineWidth = Math.max(7, width * .013);
  ctx.beginPath();
  ctx.moveTo(width * .52 + sway * .12, height * .57 + bob);
  ctx.lineTo(width * .47 + sway * .12, height * .51 + bob);
  ctx.stroke();
  ctx.strokeStyle = "#725b48";
  ctx.lineWidth = Math.max(3, width * .005);
  ctx.beginPath();
  ctx.arc(width * .45 + sway * .12, height * .5 + bob, Math.max(6, width * .018), .1, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
}

function drawFirstPersonDestination(camera) {
  if (!moveDestination) return;
  const point = projectWorldPoint(camera, moveDestination.x, moveDestination.y, 1);
  if (point.depth < 18 || point.y < camera.horizon || point.y > height) return;
  const radius = Math.max(4, Math.min(24, point.perspective * 24)) * (1 + Math.sin(elapsed * 5) * .12);
  ctx.save();
  ctx.strokeStyle = "rgba(197, 255, 227, .9)";
  ctx.fillStyle = "rgba(131, 244, 208, .15)";
  ctx.lineWidth = Math.max(1.2, radius * .12);
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, radius, radius * .35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFirstPersonReticle(camera) {
  const centerY = camera.horizon + height * .15;
  ctx.save();
  ctx.strokeStyle = "rgba(236, 255, 242, .76)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(width / 2, centerY, 5, 0, Math.PI * 2);
  ctx.moveTo(width / 2 - 10, centerY);
  ctx.lineTo(width / 2 - 6, centerY);
  ctx.moveTo(width / 2 + 6, centerY);
  ctx.lineTo(width / 2 + 10, centerY);
  ctx.moveTo(width / 2, centerY - 10);
  ctx.lineTo(width / 2, centerY - 6);
  ctx.moveTo(width / 2, centerY + 6);
  ctx.lineTo(width / 2, centerY + 10);
  ctx.stroke();
  ctx.restore();
}

function drawFirstPerson() {
  updateCameraPlayers();
  const player = localPlayer();
  const camera = getCamera(player);
  drawFirstPersonWater(camera);
  drawFirstPersonIslands(camera);
  drawFirstPersonRaft(camera);
  drawFirstPersonRaftProps(camera);
  drawFirstPersonLoot(camera);
  drawFirstPersonSurvivors(camera);
  if (cameraMode === "third-person") drawThirdPersonSelf(camera);
  drawFirstPersonDestination(camera);
  if (cameraMode === "first-person") {
    drawFirstPersonArms(camera);
    drawFirstPersonReticle(camera);
  }
}

function drawOverhead() {
  updateCameraPlayers();
  drawOcean();
  drawWorld();
  drawOverheadAvatars();
}

function drawOverheadAvatars() {
  if (!state || !avatarRenderer) return;
  const zoom = scale * cameraZoom;
  const yaw = cameraYaw || 0;
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);

  for (const player of state.players) {
    const visual = renderedPlayers.get(player.id);
    if (!visual) continue;
    const worldX = visual.x - center.x;
    const worldY = visual.y - center.y;
    const screenX = width / 2 + (worldX * cosine + worldY * sine) * zoom;
    const bob = Math.sin((visual.gait || 0) * 2) * (visual.movement > .08 ? 1.3 : .65) +
      Math.sin(elapsed * 2.1 + player.x * .01) * .45;
    const screenY = height / 2 + (-worldX * sine + worldY * cosine) * zoom + bob * zoom;
    const sprite = avatarRenderer.getSprite(player, visual, elapsed);

    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.rotate(visual.facing - yaw);
    if (!player.alive) {
      ctx.globalAlpha = .45;
      ctx.rotate(-.72);
    }
    ctx.drawImage(sprite, -23 * zoom, -33 * zoom, 46 * zoom, 62 * zoom);
    ctx.restore();
  }
}

function drawMoveDestination() {
  if (!moveDestination) return;
  const pulse = 9 + Math.sin(elapsed * 5) * 2;
  ctx.save();
  ctx.translate(moveDestination.x, moveDestination.y);
  ctx.strokeStyle = "rgba(183, 255, 225, .9)";
  ctx.fillStyle = "rgba(131, 244, 208, .16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#dbfff1";
  ctx.fill();
  ctx.restore();
}

function draw(now) {
  const delta = Math.min((now - lastFrame) / 1000, .05);
  lastFrame = now || performance.now();
  frameDelta = delta;
  elapsed += delta;
  updateMovement();
  if (avatarRenderer && state) avatarRenderer.retainPlayers(state.players);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (cameraMode === "overhead") drawOverhead();
  else drawFirstPerson();
  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

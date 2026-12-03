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
  wood: { color: "#bc895e", symbol: "▰", label: "Gỗ" },
  leaves: { color: "#73d2a0", symbol: "✿", label: "Lá cọ" },
  scrap: { color: "#c5d6dc", symbol: "⬡", label: "Kim loại" },
  coconut: { color: "#e5bd7f", symbol: "●", label: "Dừa" },
  water: { color: "#72d3f0", symbol: "◉", label: "Nước" }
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
const renderedPlayers = new Map();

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
    if (active) updateInterface();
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

nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinButton.click();
});

document.querySelector("#hook-button").addEventListener("click", () => postAction("hook"));
document.querySelector("#eat-button").addEventListener("click", () => postAction("eat"));
document.querySelector("#drink-button").addEventListener("click", () => postAction("drink"));
document.querySelector("#craft-purifier").addEventListener("click", () => postAction("craft", { item: "purifier" }));
document.querySelector("#craft-net").addEventListener("click", () => postAction("craft", { item: "net" }));
document.querySelector("#respawn-button").addEventListener("click", () => postAction("respawn"));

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
  const player = localPlayer();
  if (!active || !player?.alive || !state) return;
  moveDestination = {
    x: Math.max(center.x - 270, Math.min(center.x + 270, center.x + (event.clientX - width / 2) / scale)),
    y: Math.max(center.y - 140, Math.min(center.y + 140, center.y + (event.clientY - height / 2) / scale))
  };
  postAction("move_to", moveDestination);
});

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

  const objectiveProgress = Math.min(100, Math.round(
    (Math.min(player.inventory.wood / 5, 1) + Math.min(player.inventory.leaves / 4, 1) +
      Math.min(player.inventory.scrap / 3, 1)) / 3 * 100
  ));
  document.querySelector(".objective-progress span").style.width = `${state.structures.purifier ? 100 : objectiveProgress}%`;
  document.querySelector("#objective-text").textContent = state.structures.purifier
    ? `Máy lọc đang hoạt động · ${state.stock.water} nước ngọt trên bè`
    : `Thu thập vật liệu để chế tạo máy lọc nước · ${objectiveProgress}%`;

  const structures = [];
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
  ocean.addColorStop(0, "#318b9a");
  ocean.addColorStop(.28, "#19788c");
  ocean.addColorStop(.62, "#105d79");
  ocean.addColorStop(1, "#082f50");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * .43, height * .24, 12, width * .48, height * .43, Math.max(width, height) * .82);
  glow.addColorStop(0, "rgba(174, 237, 211, .2)");
  glow.addColorStop(.28, "rgba(77, 183, 180, .13)");
  glow.addColorStop(.68, "rgba(23, 112, 145, .045)");
  glow.addColorStop(1, "rgba(3, 26, 49, .36)");
  ctx.fillStyle = glow;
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
}

function drawWorld() {
  const centerX = width / 2;
  const centerY = height / 2;
  ctx.save();
  ctx.translate(centerX - center.x * scale, centerY - center.y * scale);
  ctx.scale(scale, scale);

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

  drawWake();
  drawLoot();
  drawRaft();
  drawPlayers();
  ctx.restore();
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
    ctx.save();
    ctx.translate(item.x, item.y + bob);
    ctx.fillStyle = "rgba(2, 23, 39, .2)";
    ctx.beginPath();
    ctx.ellipse(2, 9, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(227, 247, 241, .14)";
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(8, 34, 50, .72)";
    ctx.strokeStyle = `${style.color}88`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = style.color;
    ctx.font = "15px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(style.symbol, 0, 0);
    ctx.restore();
  }
}

function drawRaft() {
  const rx = center.x;
  const ry = center.y;

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(-.015);
  ctx.fillStyle = "rgba(4, 26, 38, .36)";
  ctx.beginPath();
  ctx.ellipse(6, 35, 365, 232, 0, 0, Math.PI * 2);
  ctx.fill();

  roundRect(ctx, -350, -205, 700, 410, 29);
  ctx.fillStyle = "#4a796d";
  ctx.fill();
  ctx.strokeStyle = "#a9b592";
  ctx.lineWidth = 8;
  ctx.stroke();
  roundRect(ctx, -341, -196, 682, 392, 23);
  ctx.fillStyle = "#a7794d";
  ctx.fill();

  for (let row = 0; row < 8; row += 1) {
    const y = -190 + row * 48;
    for (let column = 0; column < 4; column += 1) {
      const x = -338 + column * 170 + ((row % 2) * 4);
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

  ctx.strokeStyle = "rgba(61, 58, 42, .65)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-340, -162);
  ctx.lineTo(-329, -170);
  ctx.moveTo(337, 165);
  ctx.lineTo(327, 172);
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
  const smoothing = 1 - Math.exp(-delta * 17);
  const visiblePlayers = new Set();
  for (const player of state.players) {
    visiblePlayers.add(player.id);
    const isLocal = player.id === playerId;
    let visual = renderedPlayers.get(player.id);
    if (!visual) {
      visual = { x: player.x, y: player.y, facing: 0 };
      renderedPlayers.set(player.id, visual);
    }
    const dx = player.x - visual.x;
    const dy = player.y - visual.y;
    if (Math.hypot(dx, dy) > 180) {
      visual.x = player.x;
      visual.y = player.y;
    } else {
      visual.x += dx * smoothing;
      visual.y += dy * smoothing;
    }
    const distance = Math.hypot(dx, dy);
    const moving = player.alive && distance > .8;
    if (moving) {
      const desiredFacing = Math.atan2(dy, dx) + Math.PI / 2;
      let turn = ((desiredFacing - visual.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      visual.facing += turn * (1 - Math.exp(-delta * 12));
    }
    const stride = moving ? Math.sin(elapsed * 14 + player.x * .03) : 0;
    const bob = Math.sin(elapsed * (moving ? 14 : 2.4) + player.x * .01) * (moving ? 1.7 : 1);
    ctx.save();
    ctx.translate(visual.x, visual.y + bob);
    ctx.fillStyle = "rgba(9, 24, 35, .34)";
    ctx.beginPath();
    ctx.ellipse(3, 11, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isLocal) {
      ctx.strokeStyle = "rgba(152, 255, 224, .43)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 1, 22 + Math.sin(elapsed * 2.6) * 1, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!player.alive) {
      ctx.globalAlpha = .45;
      ctx.rotate(-.72);
    }
    ctx.rotate(visual.facing);
    ctx.strokeStyle = "#293945";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5, 5);
    ctx.lineTo(-6 + stride * 3, 12);
    ctx.moveTo(5, 5);
    ctx.lineTo(6 - stride * 3, 12);
    ctx.stroke();
    ctx.fillStyle = "#d8edf0";
    ctx.beginPath();
    ctx.ellipse(-6 + stride * 3, 12, 3.5, 2.2, -.12, 0, Math.PI * 2);
    ctx.ellipse(6 - stride * 3, 12, 3.5, 2.2, .12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#73523d";
    ctx.beginPath();
    ctx.roundRect(7, -2, 7, 11, 3);
    ctx.fill();
    ctx.fillStyle = "#5b4636";
    ctx.beginPath();
    ctx.roundRect(-5, -1, 10, 13, 3);
    ctx.fill();

    const jacket = ctx.createLinearGradient(-9, -5, 10, 8);
    jacket.addColorStop(0, player.color);
    jacket.addColorStop(.55, player.color);
    jacket.addColorStop(1, "#397c88");
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.ellipse(0, 1, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(238, 250, 241, .67)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 8);
    ctx.stroke();

    ctx.strokeStyle = "#34434a";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(-12 + stride * 2, 3);
    ctx.moveTo(8, -3);
    ctx.lineTo(12 - stride * 2, 3);
    ctx.stroke();
    ctx.fillStyle = "#f0c5a0";
    ctx.beginPath();
    ctx.arc(-12 + stride * 2, 3, 2.4, 0, Math.PI * 2);
    ctx.arc(12 - stride * 2, 3, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f0c5a0";
    ctx.beginPath();
    ctx.arc(0, -12, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3e342e";
    ctx.beginPath();
    ctx.arc(0, -14, 7.8, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(8, -16, 6.5, -9);
    ctx.quadraticCurveTo(2, -12, 0, -11);
    ctx.quadraticCurveTo(-5, -10, -7, -8);
    ctx.quadraticCurveTo(-9, -17, 0, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 248, 224, .82)";
    ctx.beginPath();
    ctx.ellipse(-3, -13, 2.2, 4.3, -.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    const nameWidth = Math.max(50, player.name.length * 6 + 17);
    roundRect(ctx, visual.x - nameWidth / 2, visual.y - 42, nameWidth, 18, 7);
    ctx.fillStyle = isLocal ? "rgba(9, 47, 53, .9)" : "rgba(8, 32, 46, .82)";
    ctx.fill();
    ctx.strokeStyle = isLocal ? "rgba(122, 234, 200, .42)" : "rgba(218, 241, 249, .15)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#eaf7f7";
    ctx.font = "600 9px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(player.name, visual.x, visual.y - 33);
  }
  for (const playerKey of renderedPlayers.keys()) {
    if (!visiblePlayers.has(playerKey)) renderedPlayers.delete(playerKey);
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
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawOcean();
  drawWorld();
  drawMoveDestination();
  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

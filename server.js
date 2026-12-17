const { randomInt } = require('node:crypto');
const express = require('express');
const http = require('node:http');
const path = require('node:path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || '*'
  }
});

app.use(express.static(path.join(__dirname, 'public')));

const rooms = Object.create(null);
const MAX_PLAYERS = 4;
const TOTAL_LEVELS = 10;
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_COLORS = ['#38bdf8', '#fb7185', '#4ade80', '#facc15'];

const STAGE_NAMES = [
  'Crimson Jungle',
  'Perimeter Trench',
  'Iron Foundry',
  'Acid Marsh',
  'Orbital Elevator',
  'Cryo Vault',
  'Magma Core',
  'Cyber Bastion',
  'Hive Spires',
  'Sovereign Nexus'
];

function generateRoomCode() {
  let code;
  do {
    code = Array.from(
      { length: 4 },
      () => ROOM_CODE_CHARS[randomInt(ROOM_CODE_CHARS.length)]
    ).join('');
  } while (rooms[code]);
  return code;
}

function cleanPlayerName(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const name = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return name || fallback;
}

function initLevelState(level) {
  const enemyCount = 6 + level * 3;
  const enemies = [];

  for (let i = 0; i < enemyCount; i++) {
    enemies.push({
      id: `e_${level}_${i}`,
      x: 500 + i * (180 - level * 8),
      y: 340,
      hp: 1 + Math.floor(level / 3),
      speed: 1.2 + level * 0.25,
      shootCooldown: Math.max(40, 140 - level * 10),
      type: i % 3 === 0 ? 'turret' : 'trooper'
    });
  }

  const bossHp = 25 + level * 15;
  return {
    level,
    stageName: STAGE_NAMES[level - 1],
    enemies,
    bullets: [],
    capsules: [
      { id: `cap_${level}_1`, x: 450, y: 180, weapon: 'NOVA_FAN', active: true },
      { id: `cap_${level}_2`, x: 1100, y: 160, weapon: 'PULSE_BEAM', active: true }
    ],
    boss: {
      x: 1800 + level * 150,
      y: 260,
      w: 80,
      h: 120,
      hp: bossHp,
      maxHp: bossHp,
      shootTimer: 0
    },
    cameraX: 0
  };
}

function leaveCurrentRoom(socket) {
  const code = socket.roomCode;
  if (!code || !rooms[code]) return;

  delete rooms[code].players[socket.id];
  socket.leave(code);
  delete socket.roomCode;

  if (Object.keys(rooms[code].players).length === 0) {
    delete rooms[code];
  }
}

function joinRoom(socket, code, name) {
  const room = rooms[code];
  const playerIndex = Object.keys(room.players).length;

  socket.join(code);
  socket.roomCode = code;
  room.players[socket.id] = {
    id: socket.id,
    name: cleanPlayerName(name, `Vanguard ${playerIndex + 1}`),
    color: PLAYER_COLORS[playerIndex % PLAYER_COLORS.length],
    x: 80 + playerIndex * 30,
    y: 300,
    vx: 0,
    vy: 0,
    facing: 1,
    aimY: 0,
    lives: 5,
    weapon: 'STANDARD_RIFLE',
    invuln: 60,
    grounded: false
  };

  socket.emit('joinedRoom', { code, playerId: socket.id });
}

io.on('connection', (socket) => {
  socket.on('createParty', (playerName) => {
    leaveCurrentRoom(socket);
    const code = generateRoomCode();
    rooms[code] = {
      code,
      players: {},
      state: initLevelState(1),
      completed: false
    };
    joinRoom(socket, code, cleanPlayerName(playerName, 'Vanguard 1'));
  });

  socket.on('joinParty', (request) => {
    if (!request || typeof request !== 'object') {
      socket.emit('errorMsg', 'Enter a valid party code.');
      return;
    }

    const code = typeof request.code === 'string' ? request.code.toUpperCase().trim() : '';
    if (!/^[A-HJ-NP-Z2-9]{4}$/.test(code)) {
      socket.emit('errorMsg', 'Party codes must be 4 letters or numbers.');
      return;
    }

    const room = rooms[code];
    if (!room) {
      socket.emit('errorMsg', 'Party code not found.');
      return;
    }
    if (Object.keys(room.players).length >= MAX_PLAYERS) {
      socket.emit('errorMsg', 'Party is full (maximum 4 players).');
      return;
    }

    leaveCurrentRoom(socket);
    joinRoom(socket, code, request.playerName);
  });

  socket.on('playerInput', (input) => {
    const room = rooms[socket.roomCode];
    const player = room?.players[socket.id];
    if (!player || player.lives <= 0 || !input || typeof input !== 'object') return;

    const speed = 4.5;
    player.vx = 0;
    if (input.left === true) {
      player.vx = -speed;
      player.facing = -1;
    }
    if (input.right === true) {
      player.vx = speed;
      player.facing = 1;
    }
    player.aimY = input.up === true ? -1 : (input.down === true && !player.grounded ? 1 : 0);

    if (input.jump === true && player.grounded) {
      player.vy = -11.5;
      player.grounded = false;
    }

    if (input.shoot === true && (!player.fireDelay || player.fireDelay <= 0)) {
      spawnPlayerBullets(room, player);
      player.fireDelay = player.weapon === 'PULSE_BEAM' ? 18 : 10;
    }
  });

  socket.on('disconnect', () => leaveCurrentRoom(socket));
});

function spawnPlayerBullets(room, player) {
  const speed = 10;
  const directionX = player.aimY !== 0 && player.vx === 0 ? 0 : player.facing;
  const directionY = player.aimY;
  const bulletX = player.x + (player.facing === 1 ? 24 : -4);
  const bulletY = player.y + 18;

  if (player.weapon === 'NOVA_FAN') {
    const baseAngle = Math.atan2(directionY, directionX);
    [-0.35, -0.18, 0, 0.18, 0.35].forEach((offset) => {
      room.state.bullets.push({
        owner: 'player',
        x: bulletX,
        y: bulletY,
        vx: Math.cos(baseAngle + offset) * speed,
        vy: Math.sin(baseAngle + offset) * speed,
        damage: 1,
        color: '#f97316'
      });
    });
  } else {
    const isBeam = player.weapon === 'PULSE_BEAM';
    const bulletSpeed = isBeam ? speed + 4 : speed;
    room.state.bullets.push({
      owner: 'player',
      x: bulletX,
      y: bulletY,
      vx: directionX * bulletSpeed,
      vy: directionY * bulletSpeed,
      damage: isBeam ? 3 : 1,
      color: isBeam ? '#38bdf8' : '#fde047'
    });
  }
}

function isOnPlatform(x) {
  for (let platformX = 300; platformX < 3600; platformX += 600) {
    if (x >= platformX && x <= platformX + 220) return true;
  }
  return false;
}

function updateRoom(room) {
  const state = room.state;
  const players = Object.values(room.players);
  if (players.length === 0 || room.completed) return;

  const alivePlayers = players.filter((player) => player.lives > 0);
  if (alivePlayers.length > 0) {
    const leadX = Math.max(...alivePlayers.map((player) => player.x));
    if (leadX - state.cameraX > 350) {
      state.cameraX = Math.min(state.boss.x - 500, leadX - 350);
    }
  }

  players.forEach((player) => {
    if (player.lives <= 0) return;
    if (player.fireDelay > 0) player.fireDelay--;
    if (player.invuln > 0) player.invuln--;

    const previousY = player.y;
    player.x += player.vx;
    player.y += player.vy;
    player.vy += 0.55;
    player.grounded = false;

    if (player.y >= 340) {
      player.y = 340;
      player.vy = 0;
      player.grounded = true;
    } else if (
      player.vy > 0 &&
      previousY + 40 <= 260 &&
      player.y + 40 >= 260 &&
      isOnPlatform(player.x)
    ) {
      player.y = 220;
      player.vy = 0;
      player.grounded = true;
    }

    player.x = Math.max(state.cameraX + 10, Math.min(state.cameraX + 760, player.x));

    state.capsules.forEach((capsule) => {
      if (capsule.active && Math.abs(player.x - capsule.x) < 35 && Math.abs(player.y - capsule.y) < 45) {
        capsule.active = false;
        player.weapon = capsule.weapon;
      }
    });
  });

  state.bullets.forEach((bullet) => {
    bullet.x += bullet.vx;
    bullet.y += bullet.vy;
  });

  state.enemies.forEach((enemy) => {
    if (enemy.hp <= 0 || enemy.x >= state.cameraX + 820 || enemy.x <= state.cameraX - 50) return;
    if (enemy.type === 'trooper') enemy.x -= enemy.speed;
    enemy.shootCooldown--;
    if (enemy.shootCooldown <= 0 && alivePlayers.length > 0) {
      const target = alivePlayers[0];
      const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      const speed = 3.5 + state.level * 0.35;
      state.bullets.push({
        owner: 'enemy',
        x: enemy.x,
        y: enemy.y + 15,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: '#ef4444'
      });
      enemy.shootCooldown = Math.max(45, 130 - state.level * 8);
    }
  });

  const boss = state.boss;
  if (boss.hp > 0 && boss.x < state.cameraX + 780) {
    boss.shootTimer++;
    const fireRate = Math.max(25, 75 - state.level * 5);
    if (boss.shootTimer >= fireRate && alivePlayers.length > 0) {
      boss.shootTimer = 0;
      [-0.25, 0, 0.25].forEach((offset) => {
        const target = alivePlayers[randomInt(alivePlayers.length)];
        const angle = Math.atan2(target.y - (boss.y + 40), target.x - boss.x) + offset;
        const speed = 4 + state.level * 0.3;
        state.bullets.push({
          owner: 'enemy',
          x: boss.x,
          y: boss.y + 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: '#ec4899'
        });
      });
    }
  }

  state.bullets = state.bullets.filter((bullet) => {
    if (bullet.x < state.cameraX - 50 || bullet.x > state.cameraX + 850 || bullet.y < 0 || bullet.y > 450) {
      return false;
    }

    if (bullet.owner === 'player') {
      for (const enemy of state.enemies) {
        if (enemy.hp > 0 && Math.abs(bullet.x - enemy.x) < 25 && Math.abs(bullet.y - (enemy.y + 20)) < 25) {
          enemy.hp -= bullet.damage;
          return false;
        }
      }
      if (
        boss.hp > 0 &&
        bullet.x > boss.x &&
        bullet.x < boss.x + boss.w &&
        bullet.y > boss.y &&
        bullet.y < boss.y + boss.h
      ) {
        boss.hp -= bullet.damage;
        return false;
      }
      return true;
    }

    for (const player of alivePlayers) {
      if (player.invuln <= 0 && Math.abs(bullet.x - (player.x + 12)) < 16 && Math.abs(bullet.y - (player.y + 20)) < 22) {
        player.lives--;
        player.weapon = 'STANDARD_RIFLE';
        player.invuln = 90;
        return false;
      }
    }
    return true;
  });

  if (boss.hp <= 0) {
    if (state.level < TOTAL_LEVELS) {
      room.state = initLevelState(state.level + 1);
      players.forEach((player, index) => {
        player.x = 80 + index * 30;
        player.y = 300;
        player.vx = 0;
        player.vy = 0;
        player.grounded = false;
        if (player.lives <= 0) player.lives = 3;
      });
    } else {
      room.completed = true;
      io.to(room.code).emit('victory');
    }
  }

  io.to(room.code).emit('gameState', {
    players: room.players,
    state: room.state
  });
}

setInterval(() => {
  Object.values(rooms).forEach(updateRoom);
}, 1000 / 60);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Vanguard Force server running on port ${PORT}`);
});

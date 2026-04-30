const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gameContainer = document.getElementById('game-container');

// UI Elements
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const scoreElement = document.getElementById('score');
const livesElement = document.getElementById('lives');
const finalScoreElement = document.getElementById('final-score');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const powerupDisplay = document.getElementById('powerup-display');

// Web Audio API helper for sound effects
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    if (type === 'shoot') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);
        gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.1);
    } else if (type === 'explosion') {
        osc.type = 'sawtooth';
        // Add a bit of randomness to explosion pitch
        osc.frequency.setValueAtTime(120 + Math.random()*50, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(10, audioCtx.currentTime + 0.3);
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
    } else if (type === 'powerup') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(1200, audioCtx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);
    } else if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(200, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(50, audioCtx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);
    }
}

// Resize Canvas
function resizeCanvas() {
    canvas.width = window.innerWidth;
    if (canvas.width > 800) canvas.width = 800;
    canvas.height = window.innerHeight;
    if (canvas.height > 1000) canvas.height = 1000;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Game State
let isPlaying = false;
let score = 0;
let lives = 3;
let animationId;
let lastTime = 0;
let enemySpawnTimer = 0;
let enemySpawnInterval = 1000;

// Input State
const keys = {ArrowLeft: false, ArrowRight: false, Space: false};
let mouseX = canvas.width / 2;
let isShootingAction = false;

window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft') keys.ArrowLeft = true;
    if (e.code === 'ArrowRight') keys.ArrowRight = true;
    if (e.code === 'Space') keys.Space = true;
});
window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft') keys.ArrowLeft = false;
    if (e.code === 'ArrowRight') keys.ArrowRight = false;
    if (e.code === 'Space') keys.Space = false;
});

const pointerMove = (clientX) => { const rect = canvas.getBoundingClientRect(); mouseX = clientX - rect.left; };
canvas.addEventListener('pointerdown', (e) => { isShootingAction = true; pointerMove(e.clientX); });
canvas.addEventListener('pointermove', (e) => { if (isShootingAction || e.pointerType !== 'touch') pointerMove(e.clientX); });
canvas.addEventListener('pointerup', () => { isShootingAction = false; });
canvas.addEventListener('pointercancel', () => { isShootingAction = false; });

// Screen Shake helper
function shakeScreen() {
    gameContainer.classList.add('shake');
    setTimeout(() => { gameContainer.classList.remove('shake'); }, 400);
}

// Classes
class Player {
    constructor() {
        this.width = 44;
        this.height = 44;
        this.x = canvas.width / 2;
        this.y = canvas.height - 70;
        this.speed = 8;
        this.color = '#00ffff';
        this.lastShot = 0;
        this.fireRate = 120;
        this.invulnerableTimer = 0;
        this.powerupTimer = 0; 
        this.activePowerup = false;
        
        // Animation properties
        this.tiltAngle = 0;
        this.flameState = 0;
        this.vx = 0; 
    }

    draw() {
        if (this.invulnerableTimer > 0) {
            if (Math.floor(Date.now() / 100) % 2 === 0) return; // Blink effect
        }
        
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.tiltAngle);
        
        // Engine Flame Animation
        this.flameState += 0.5;
        const flameLength = 15 + Math.sin(this.flameState) * 5;
        
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ff5500';
        ctx.fillStyle = '#ffaa00';
        ctx.beginPath();
        ctx.moveTo(-8, this.height / 2 - 8);
        ctx.lineTo(8, this.height / 2 - 8);
        ctx.lineTo(0, this.height / 2 + flameLength);
        ctx.fill();
        ctx.closePath();

        // Spaceship Body Glow
        ctx.shadowBlur = this.activePowerup ? 30 : 20;
        ctx.shadowColor = this.activePowerup ? '#00ff00' : this.color;
        
        // Draw intricate spaceship body
        ctx.fillStyle = this.activePowerup ? '#00ff00' : this.color;
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2); // Nose
        ctx.lineTo(this.width / 2, this.height / 2); // Right Wing tip
        ctx.lineTo(12, this.height / 2 - 10); // Right inner wing
        ctx.lineTo(-12, this.height / 2 - 10); // Left inner wing
        ctx.lineTo(-this.width / 2, this.height / 2); // Left Wing tip
        ctx.closePath();
        ctx.fill();
        
        // Cockpit window
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(0, -this.height / 4);
        ctx.lineTo(4, 5);
        ctx.lineTo(-4, 5);
        ctx.fill();
        ctx.closePath();

        ctx.restore();
    }

    update(deltaTime) {
        if (this.invulnerableTimer > 0) this.invulnerableTimer -= deltaTime;
        if (this.powerupTimer > 0) {
            this.powerupTimer -= deltaTime;
            this.activePowerup = true;
            powerupDisplay.classList.remove('hidden');
            if (this.powerupTimer <= 0) {
                this.activePowerup = false;
                powerupDisplay.classList.add('hidden');
            }
        }

        // Velocity Tracking and Tilting logic
        let targetVx = 0;
        if (keys.ArrowLeft) targetVx = -this.speed;
        if (keys.ArrowRight) targetVx = this.speed;
        
        // Mouse / Touch movement tracking
        if (!keys.ArrowLeft && !keys.ArrowRight) {
             targetVx = (mouseX - this.x) * 0.2;
             if (targetVx > this.speed) targetVx = this.speed;
             if (targetVx < -this.speed) targetVx = -this.speed;
        }

        // Smoothly adjust current velocity to target velocity
        this.vx += (targetVx - this.vx) * 0.2;
        this.x += this.vx;
        
        // Calculate tilt based on velocity (max approx 20 degrees = 0.35 radians)
        const maxTilt = 0.35;
        this.tiltAngle = (this.vx / this.speed) * maxTilt;

        // Screen constraints
        if (this.x < this.width / 2) {
             this.x = this.width / 2;
             this.vx = 0;
        }
        if (this.x > canvas.width - this.width / 2) {
             this.x = canvas.width - this.width / 2;
             this.vx = 0;
        }

        // Shooting logic integrating rotation
        const now = Date.now();
        if ((keys.Space || isShootingAction) && now - this.lastShot > this.fireRate) {
            // Adjust spawn points relative to rotation
            const cosT = Math.cos(this.tiltAngle);
            const sinT = Math.sin(this.tiltAngle);
            
            if (this.activePowerup) {
                // Shoot from wings
                const leftProjX = this.x + (-15 * cosT - (-10 * sinT));
                const leftProjY = this.y + (-15 * sinT + (-10 * cosT));
                const rightProjX = this.x + (15 * cosT - (-10 * sinT));
                const rightProjY = this.y + (15 * sinT + (-10 * cosT));
                
                projectiles.push(new Projectile(leftProjX, leftProjY, '#00ff00'));
                projectiles.push(new Projectile(rightProjX, rightProjY, '#00ff00'));
            } else {
                // Shoot from nose
                const noseX = this.x + (0 * cosT - (-this.height/2 * sinT));
                const noseY = this.y + (0 * sinT + (-this.height/2 * cosT));
                projectiles.push(new Projectile(noseX, noseY, this.color));
            }
            playSound('shoot');
            this.lastShot = now;
        }
    }
}

class Projectile {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.radius = 4;
        this.speed = 15;
        this.color = color;
        this.markedForDeletion = false;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    update() {
        this.y -= this.speed;
        if (this.y + this.radius < 0) this.markedForDeletion = true;
    }
}

class Enemy {
    constructor() {
        this.radius = 15 + Math.random() * 15;
        this.x = Math.random() * (canvas.width - this.radius * 2) + this.radius;
        this.y = -this.radius;
        this.speed = (2 + Math.random() * 3) + (score * 0.015);
        this.color = '#ff0055';
        this.markedForDeletion = false;
        this.angle = 0;
        this.spin = (Math.random() - 0.5) * 0.2;
        // 10% chance to drop powerup
        this.hasPowerup = Math.random() < 0.1;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.hasPowerup ? '#00ff00' : this.color;
        ctx.strokeStyle = this.hasPowerup ? '#00ff00' : this.color;
        ctx.lineWidth = 3;
        
        ctx.beginPath();
        ctx.moveTo(0, -this.radius);
        ctx.lineTo(this.radius, 0);
        ctx.lineTo(0, this.radius);
        ctx.lineTo(-this.radius, 0);
        ctx.closePath();
        ctx.stroke();
        
        ctx.fillStyle = this.hasPowerup ? 'rgba(0, 255, 0, 0.2)' : 'rgba(255, 0, 85, 0.2)';
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.y += this.speed;
        this.angle += this.spin;
        if (this.y - this.radius > canvas.height) this.markedForDeletion = true;
    }
}

class DropItem {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 10;
        this.speed = 3;
        this.color = '#00ff00';
        this.markedForDeletion = false;
        this.angle = 0;
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;
        
        ctx.beginPath();
        ctx.rect(-this.radius/2, -this.radius/2, this.radius, this.radius);
        ctx.fill();
        ctx.restore();
    }
    
    update() {
        this.y += this.speed;
        this.angle += 0.1;
        if (this.y - this.radius > canvas.height) this.markedForDeletion = true;
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.radius = Math.random() * 3 + 1;
        this.color = color;
        const velocity = Math.random() * 6 + 2;
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * velocity;
        this.vy = Math.sin(angle) * velocity;
        this.alpha = 1;
        this.markedForDeletion = false;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.alpha -= 0.02;
        if (this.alpha <= 0) this.markedForDeletion = true;
    }
}

class Star {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.radius = Math.random() * 1.5;
        this.speed = this.radius * 0.5;
        this.alpha = Math.random();
    }
    draw() {
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    update() {
        this.y += this.speed;
        if (this.y > canvas.height) {
            this.y = 0;
            this.x = Math.random() * canvas.width;
        }
    }
}

// Global Entities
let player;
let projectiles = [];
let enemies = [];
let particles = [];
let drops = [];
let stars = [];

function initGame() {
    resizeCanvas();
    player = new Player();
    projectiles = [];
    enemies = [];
    particles = [];
    drops = [];
    score = 0;
    lives = 3;
    scoreElement.innerText = score;
    livesElement.innerText = lives;
    powerupDisplay.classList.add('hidden');
    enemySpawnInterval = 1000;
    enemySpawnTimer = 0;
    
    if (stars.length === 0) {
        for(let i=0; i<150; i++) stars.push(new Star());
    }
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 20; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function spawnEnemies(deltaTime) {
    enemySpawnTimer += deltaTime;
    const currentInterval = Math.max(300, enemySpawnInterval - (score * 5));
    if (enemySpawnTimer > currentInterval) {
        enemies.push(new Enemy());
        enemySpawnTimer = 0;
    }
}

function checkCollisions() {
    // Projectiles hit Enemies
    projectiles.forEach(p => {
        enemies.forEach(e => {
            if (p.markedForDeletion || e.markedForDeletion) return;
            const dist = Math.hypot(p.x - e.x, p.y - e.y);
            if (dist < p.radius + e.radius) {
                p.markedForDeletion = true;
                e.markedForDeletion = true;
                createExplosion(e.x, e.y, e.color);
                playSound('explosion');
                score += 10;
                scoreElement.innerText = score;
                
                if (e.hasPowerup) {
                    drops.push(new DropItem(e.x, e.y));
                }
            }
        });
    });

    // Enemies hit Player
    if (player.invulnerableTimer <= 0) {
        enemies.forEach(e => {
            if (e.markedForDeletion) return;
            const dist = Math.hypot(player.x - e.x, player.y - e.y);
            if (dist < e.radius + player.width/3) { 
                e.markedForDeletion = true;
                playerHit();
            }
        });
    }
    
    // Player hits Drop
    drops.forEach(d => {
        if (d.markedForDeletion) return;
        const dist = Math.hypot(player.x - d.x, player.y - d.y);
        if (dist < d.radius + player.width/2) {
            d.markedForDeletion = true;
            player.powerupTimer = 5000; // 5 seconds of double shot
            playSound('powerup');
        }
    });
}

function playerHit() {
    lives--;
    livesElement.innerText = lives;
    shakeScreen();
    createExplosion(player.x, player.y, player.color);
    playSound('hit');
    
    if (lives <= 0) {
        gameOver();
    } else {
        player.invulnerableTimer = 2000; // 2 seconds invulnerability
    }
}

function gameOver() {
    isPlaying = false;
    setTimeout(() => {
        gameOverScreen.classList.remove('hidden');
        finalScoreElement.innerText = score;
    }, 500);
}

function loop(currentTime) {
    if (!isPlaying) {
        ctx.fillStyle = 'rgba(5, 5, 15, 1)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        stars.forEach(s => { s.update(); s.draw(); });
        if (animationId) cancelAnimationFrame(animationId);
        return;
    }

    const deltaTime = currentTime - lastTime;
    lastTime = currentTime;

    ctx.fillStyle = 'rgba(5, 5, 15, 0.3)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    stars.forEach(s => { s.update(); s.draw(); });

    player.update(deltaTime);
    player.draw();

    spawnEnemies(deltaTime);

    [projectiles, enemies, drops, particles].forEach(arr => {
        arr.forEach(obj => {
            obj.update();
            obj.draw();
        });
    });

    checkCollisions();

    projectiles = projectiles.filter(p => !p.markedForDeletion);
    enemies = enemies.filter(e => !e.markedForDeletion);
    drops = drops.filter(d => !d.markedForDeletion);
    particles = particles.filter(p => !p.markedForDeletion);

    animationId = requestAnimationFrame(loop);
}

// Background idle animation
initGame();
ctx.fillStyle = '#05050f';
ctx.fillRect(0,0, canvas.width, canvas.height);
stars.forEach(s => s.draw());

// Event Listeners for UI
startBtn.addEventListener('click', () => {
    // Resume audio context on user interaction
    if (audioCtx.state === 'suspended') audioCtx.resume();
    startScreen.classList.add('hidden');
    initGame();
    isPlaying = true;
    lastTime = performance.now();
    loop(lastTime);
});

restartBtn.addEventListener('click', () => {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    gameOverScreen.classList.add('hidden');
    initGame();
    isPlaying = true;
    lastTime = performance.now();
    loop(lastTime);
});

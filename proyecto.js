// Variable global para guardar el estado del joystick
window.joystickInput = { x: 0, y: 0 };

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.querySelector('.game-canvas'); // Usando la clase como indicaste
  if (!canvas) {
    console.error('No se encontró el elemento canvas');
    return;
  }
  
  canvas.width = 1280; // Resolución fija del juego
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  // Enfoque automático para que el teclado responda desde el inicio
  canvas.setAttribute('tabindex', '0');
  canvas.focus();

  // Elementos HUD (protegidos para evitar errores si alguno falta)
  const riverBar = document.getElementById('riverBar');
  const riverPct = document.getElementById('riverPct');
  const hpBar = document.getElementById('hpBar');
  const hpPct = document.getElementById('hpPct');
  const cutBar = document.getElementById('cutBar');
  const cutStatus = document.getElementById('cutStatus');
  const bossBar = document.getElementById('bossBar');
  const bossPct = document.getElementById('bossPct');
  const scoreText = document.getElementById('scoreText');
  const endBanner = document.getElementById('endBanner');
  const endTitle = document.getElementById('endTitle');
  const endDesc = document.getElementById('endDesc');
  const restartBtn = document.getElementById('restartBtn');

  // Ajuste de variables internas (W y H representan la resolución lógica, no la pantalla real)
  let W = canvas.width;
  let H = canvas.height;

  let gameStarted = false;
  const startBtn = document.getElementById('startBtn');
  const startScreen = document.getElementById('startScreen');

  startBtn?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    canvas.focus();
    gameStarted = true;
    
    if (startScreen) {
      startScreen.style.display = 'none';
    }
    startBtn.style.display = 'none';
  });

  const greninjaImg = new Image();
  greninjaImg.onerror = () => console.error('Falló la carga de greninja.png en:', greninjaImg.src);
  greninjaImg.src = 'greninja.png';

  const garbodorImg = new Image();
  garbodorImg.onerror = () => console.error('Falló la carga de garbodor.png en:', garbodorImg.src);
  garbodorImg.src = 'garbodor.png';


   // Lógica del Joystick Virtual (Pointer Events)
  const joystick = document.getElementById('joystick');
  const knob = document.getElementById('joystickKnob');
  const maxRadius = 35;
  let joyPointerId = null;

  function updateJoystick(e) {
    const rect = joystick.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = e.clientX - centerX;
    let dy = e.clientY - centerY;
    const distance = Math.hypot(dx, dy);

    if (distance > maxRadius) {
      dx = (dx / distance) * maxRadius;
      dy = (dy / distance) * maxRadius;
    }

    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    window.joystickInput.x = dx / maxRadius;
    window.joystickInput.y = dy / maxRadius;
  }

  function resetJoystick() {
    joyPointerId = null;
    knob.style.transform = 'translate(0px, 0px)';
    window.joystickInput.x = 0;
    window.joystickInput.y = 0;
  }

  if (joystick && knob) {
    joystick.addEventListener('pointerdown', (e) => {
      if (joyPointerId !== null) return;
      e.preventDefault();
      joyPointerId = e.pointerId;
      joystick.setPointerCapture(e.pointerId); // sigue al dedo aunque salga del círculo
      updateJoystick(e);
    });

    joystick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoystick(e);
    });

    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((evt) => {
      joystick.addEventListener(evt, (e) => {
        if (e.pointerId === joyPointerId) resetJoystick();
      });
    });
  }
  // Estado del juego
  let gameOver = false;
  let score = 0;
  let riverPurity = 100;
  let timeElapsed = 0;
  let waveCounter = 0;

  // Controles de PC
  const keys = {};
  let mouseDownLeft = false;

  document.addEventListener(
    'keydown',
    (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keys[e.code] = true;
      if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        triggerCut();
      }
    },
    true
  );

  document.addEventListener(
    'keyup',
    (e) => {
      keys[e.code] = false;
    },
    true
  );

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouseDownLeft = false;
    window.joystickInput = { x: 0, y: 0 };
  });

  canvas.addEventListener('mousedown', (e) => {
    canvas.focus();
    if (e.button === 0) mouseDownLeft = true;
    if (e.button === 2) triggerCut();
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDownLeft = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Compatibilidad con toques en botones de celular
    // Botones de habilidades (mouse + táctil)
  let mobileFire = false;
  const btnShuriken = document.getElementById('btnShuriken');
  const btnCut = document.getElementById('btnCut');

  btnShuriken?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    mobileFire = true;          // mantener presionado = disparo continuo
    shootShuriken();
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => {
    btnShuriken?.addEventListener(evt, () => { mobileFire = false; });
  });

  btnCut?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerCut();
  });

  restartBtn?.addEventListener('click', (e) => {
    e.currentTarget.blur();
    canvas.focus();
    resetGame();
  });

  // Entidades principales
  const greninja = {
    x: 160,
    y: H * 0.5,
    width: 110,
    height: 110,
    r: 35,
    speed: 420,
    hp: 100,
    maxHp: 100,
    shootCooldown: 0,
    cutCooldown: 0,
    cutMaxCooldown: 2.0,
    cutActiveTimer: 0,
    dashVx: 0,
    invuln: 0
  };

  const garbodor = {
    x: W - 210,
    y: H * 0.5,
    width: 240,
    height: 240,
    r: 105,
    hp: 1600,
    maxHp: 1600,
    vy: 145,
    waveTimer: 4.0,
    hurtFlash: 0,
    slamAnim: 0
  };

  let shurikens = [];
  let acidWaves = [];
  let slashes = [];
  let particles = [];

  function resetGame() {
    gameOver = false;
    score = 0;
    riverPurity = 100;
    timeElapsed = 0;
    waveCounter = 0;

    greninja.x = Math.min(170, W * 0.18);
    greninja.y = H * 0.5;
    greninja.hp = 100;
    greninja.shootCooldown = 0;
    greninja.cutCooldown = 0;
    greninja.cutActiveTimer = 0;
    greninja.dashVx = 0;

    garbodor.x = W - Math.min(220, W * 0.2);
    garbodor.y = H * 0.5;
    garbodor.hp = garbodor.maxHp;
    garbodor.waveTimer = 4.0;
    garbodor.slamAnim = 0;

    shurikens = [];
    acidWaves = [];
    slashes = [];
    particles = [];
    if (endBanner) endBanner.style.display = 'none';
  }

  function shootShuriken() {
    if (gameOver || greninja.shootCooldown > 0) return;
    greninja.shootCooldown = 0.2;

    shurikens.push({
      x: greninja.x + 42,
      y: greninja.y,
      vx: 780,
      r: 18,
      angle: 0,
      damage: 28
    });

    spawnParticles(greninja.x + 36, greninja.y, '#38bdf8', 6);
  }

  function triggerCut() {
    if (gameOver || greninja.cutCooldown > 0) return;
    greninja.cutCooldown = greninja.cutMaxCooldown;
    greninja.cutActiveTimer = 0.3;
    greninja.dashVx = 1020;
    greninja.invuln = 0.42;

    slashes.push({
      x: greninja.x + 52,
      y: greninja.y,
      life: 0.28,
      maxLife: 0.28
    });

    for (const wave of acidWaves) {
      for (const seg of wave.segments) {
        if (!seg.cleared && Math.hypot(seg.x - (greninja.x + 75), seg.y - greninja.y) < 130) {
          seg.cleared = true;
          riverPurity = Math.min(100, riverPurity + 2.5);
          score += 35;
          spawnParticles(seg.x, seg.y, '#38bdf8', 12);
        }
      }
    }
  }

  function spawnMaxOozeWave() {
    garbodor.slamAnim = 0.45;
    waveCounter++;

    const speed = 290;
    const startX = garbodor.x - 105;
    const startY = Math.max(120, Math.min(H - 95, garbodor.y));

    const segments = [
      {
        x: startX,
        y: startY,
        w: 64,
        h: 74,
        cleared: false,
        phase: waveCounter * 0.6
      }
    ];

    riverPurity = Math.max(0, riverPurity - 3);
    acidWaves.push({
      x: startX,
      vx: -speed,
      segments
    });
    spawnParticles(startX, startY, '#a855f7', 20);
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 190;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 3 + Math.random() * 4.5,
        color,
        life: 0.35 + Math.random() * 0.25
      });
    }
  }

  function update(dt) {
    if (!gameStarted || gameOver) return;
    timeElapsed += dt;

    if (greninja.shootCooldown > 0) greninja.shootCooldown -= dt;
    if (greninja.cutCooldown > 0) greninja.cutCooldown -= dt;
    if (greninja.invuln > 0) greninja.invuln -= dt;
    if (garbodor.hurtFlash > 0) garbodor.hurtFlash -= dt;
    if (garbodor.slamAnim > 0) garbodor.slamAnim -= dt;

        if (mouseDownLeft || keys['Space'] || mobileFire) {
      shootShuriken();
    }

    // --- CÁLCULO DE MOVIMIENTO MEJORADO (TECLADO + JOYSTICK) ---
    let mx = 0;
    let my = 0;
    
    // 1. Leer teclado
    if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) my += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;

    // 2. Sumar Joystick
    mx += window.joystickInput.x;
    my += window.joystickInput.y;

    // 3. Limitar la velocidad máxima a 1 (para diagonales y combinaciones de PC+Móvil)
    const moveMagnitude = Math.hypot(mx, my);
    if (moveMagnitude > 1) {
      mx /= moveMagnitude;
      my /= moveMagnitude;
    }

    greninja.x += mx * greninja.speed * dt + greninja.dashVx * dt;
    greninja.y += my * greninja.speed * dt;
    greninja.dashVx *= Math.pow(0.04, dt);

    const maxX = Math.max(120, W - 280);
    const maxY = Math.max(140, H - 75);
    greninja.x = Math.max(70, Math.min(maxX, greninja.x));
    greninja.y = Math.max(105, Math.min(maxY, greninja.y));

    // Corte activo deshace el Maxiácido
    if (greninja.cutActiveTimer > 0) {
      greninja.cutActiveTimer -= dt;

      for (const wave of acidWaves) {
        for (const seg of wave.segments) {
          if (!seg.cleared && Math.hypot(seg.x - greninja.x, seg.y - greninja.y) < 95) {
            seg.cleared = true;
            riverPurity = Math.min(100, riverPurity + 2.5);
            score += 35;
            spawnParticles(seg.x, seg.y, '#7dd3fc', 12);
          }
        }
      }

      if (Math.hypot(greninja.x - garbodor.x, greninja.y - garbodor.y) < greninja.r + garbodor.r + 20) {
        garbodor.hp -= 150;
        garbodor.hurtFlash = 0.16;
        greninja.cutActiveTimer = 0;
        greninja.dashVx = -440;
        score += 120;
        spawnParticles(garbodor.x - 60, greninja.y, '#7dd3fc', 18);
      }
    }

    // Movimiento de Garbodor
    garbodor.x = W - Math.min(210, W * 0.2);
    garbodor.y += garbodor.vy * dt;
    if (garbodor.y < 150) {
      garbodor.y = 150;
      garbodor.vy = Math.abs(garbodor.vy);
    }
    if (garbodor.y > H - 140) {
      garbodor.y = H - 140;
      garbodor.vy = -Math.abs(garbodor.vy);
    }

    garbodor.waveTimer -= dt;
    if (garbodor.waveTimer <= 0) {
      spawnMaxOozeWave();
      garbodor.waveTimer = 4.0;
    }

    // Shurikens de Agua
    for (let i = shurikens.length - 1; i >= 0; i--) {
      const s = shurikens[i];
      s.x += s.vx * dt;
      s.angle += 18 * dt;

      let hitWave = false;
      for (const wave of acidWaves) {
        for (const seg of wave.segments) {
          if (
            !seg.cleared &&
            Math.abs(s.x - seg.x) < seg.w * 0.5 + s.r &&
            Math.abs(s.y - seg.y) < seg.h * 0.5 + s.r * 0.6
          ) {
            seg.cleared = true;
            riverPurity = Math.min(100, riverPurity + 2.5);
            score += 35;
            spawnParticles(seg.x, seg.y, '#38bdf8', 12);
            hitWave = true;
            break;
          }
        }
        if (hitWave) break;
      }

      if (hitWave) {
        shurikens.splice(i, 1);
        continue;
      }

      if (Math.hypot(s.x - garbodor.x, s.y - garbodor.y) < s.r + garbodor.r - 12) {
        garbodor.hp -= s.damage;
        garbodor.hurtFlash = 0.08;
        score += 15;
        spawnParticles(s.x, s.y, '#38bdf8', 7);
        shurikens.splice(i, 1);
        continue;
      }

      if (s.x > W + 40) shurikens.splice(i, 1);
    }

    // Maxiácido tocando el río
    for (let i = acidWaves.length - 1; i >= 0; i--) {
      const wave = acidWaves[i];
      wave.x += wave.vx * dt;
      let activeSegments = 0;

      for (const seg of wave.segments) {
        seg.x = wave.x + Math.sin(timeElapsed * 6 + seg.phase) * 10;

        if (!seg.cleared) {
          activeSegments++;
          riverPurity = Math.max(0, riverPurity - 0.35 * dt);

          if (
            greninja.invuln <= 0 &&
            Math.abs(greninja.x - seg.x) < seg.w * 0.45 + greninja.r - 6 &&
            Math.abs(greninja.y - seg.y) < seg.h * 0.45 + greninja.r - 6
          ) {
            greninja.hp -= 16;
            greninja.invuln = 0.75;
            spawnParticles(greninja.x, greninja.y, '#a855f7', 14);
          }
        }
      }

      if (wave.x < -50) {
        if (activeSegments > 0) {
          riverPurity = Math.max(0, riverPurity - activeSegments * 2.5);
        } else {
          score += 100;
        }
        acidWaves.splice(i, 1);
      }
    }

    // Tajos y partículas
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt;
      slashes[i].x += 360 * dt;
      if (slashes[i].life <= 0) slashes.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Actualizar HUD
    const displayPurity = Math.round(riverPurity);
    if (riverBar) riverBar.style.width = `${Math.max(0, riverPurity)}%`;
    if (riverPct) riverPct.textContent = `${displayPurity}%`;

    if (hpBar) hpBar.style.width = `${Math.max(0, greninja.hp)}%`;
    if (hpPct) hpPct.textContent = `${Math.max(0, Math.ceil(greninja.hp))}%`;

    const cutReadyPct = Math.min(
      100,
      ((greninja.cutMaxCooldown - Math.max(0, greninja.cutCooldown)) / greninja.cutMaxCooldown) * 100
    );
    if (cutBar) cutBar.style.width = `${cutReadyPct}%`;
    if (cutStatus) cutStatus.textContent = greninja.cutCooldown <= 0 ? 'LISTO' : `${greninja.cutCooldown.toFixed(1)}s`;

    const bossRatio = Math.max(0, (garbodor.hp / garbodor.maxHp) * 100);
    if (bossBar) bossBar.style.width = `${bossRatio}%`;
    if (bossPct) bossPct.textContent = `${Math.ceil(bossRatio)}%`;
    if (scoreText) scoreText.textContent = `Puntos: ${score}`;

    if (garbodor.hp <= 0 || greninja.hp <= 0 || riverPurity <= 0) {
      finishGame();
    }
  }

  function finishGame() {
    gameOver = true;
    if (endBanner) endBanner.style.display = 'flex';

    const finalPurity = Math.round(riverPurity);

    if (endTitle) {
      if (finalPurity >= 85) {
        endTitle.textContent = 'El río ya está limpio';
      } else if (finalPurity >= 60) {
        endTitle.textContent = 'Nada más una limpieza y el río se pondrá limpio';
      } else {
        endTitle.textContent = 'Toda la región Kalos está intoxicada';
      }
    }

    if (endDesc) {
      endDesc.textContent = `Pureza final del río: ${finalPurity}% | Puntos obtenidos: ${score}`;
    }
  }

  function drawRiver() {
    const pollution = 1 - riverPurity / 100;
    const rTop = Math.round(14 + pollution * 68);
    const gTop = Math.round(135 - pollution * 25);
    const bTop = Math.round(185 - pollution * 115);

    const waterGrad = ctx.createLinearGradient(0, 0, 0, H);
    waterGrad.addColorStop(0, `rgb(${rTop}, ${gTop}, ${bTop})`);
    waterGrad.addColorStop(1, `rgb(${Math.round(rTop * 0.55)}, ${Math.round(gTop * 0.7)}, ${Math.round(bTop * 0.85)})`);
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    for (let row = 1; row <= 8; row++) {
      const y = (H / 9) * row;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const waveY = y + Math.sin(x * 0.015 - timeElapsed * 3.5 + row) * 4;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }
  }

  function drawCharacters() {
    ctx.save();
    if (greninja.invuln > 0 && Math.floor(timeElapsed * 20) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }
    if (greninjaImg.complete && greninjaImg.naturalWidth > 0) {
      ctx.drawImage(
        greninjaImg,
        greninja.x - greninja.width / 2,
        greninja.y - greninja.height / 2,
        greninja.width,
        greninja.height
      );
    } else {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(greninja.x, greninja.y, greninja.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const slamOffset = garbodor.slamAnim > 0 ? Math.sin(garbodor.slamAnim * 18) * 16 : 0;
    ctx.save();
    if (garbodor.hurtFlash > 0) {
      ctx.filter = 'brightness(1.7)';
    }
    if (garbodorImg.complete && garbodorImg.naturalWidth > 0) {
      ctx.drawImage(
        garbodorImg,
        garbodor.x - garbodor.width / 2,
        garbodor.y + slamOffset - garbodor.height / 2,
        garbodor.width,
        garbodor.height
      );
    } else {
      ctx.fillStyle = '#4d7c0f';
      ctx.beginPath();
      ctx.arc(garbodor.x, garbodor.y + slamOffset, garbodor.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAttacks() {
    for (const wave of acidWaves) {
      for (const seg of wave.segments) {
        if (seg.cleared) continue;

        ctx.save();
        ctx.translate(seg.x, seg.y);

        const waveGrad = ctx.createLinearGradient(-seg.w * 0.6, 0, seg.w * 0.6, 0);
        waveGrad.addColorStop(0, '#a3e635');
        waveGrad.addColorStop(0.45, '#9333ea');
        waveGrad.addColorStop(1, 'rgba(88, 28, 135, 0.25)');

        ctx.fillStyle = waveGrad;
        ctx.beginPath();
        ctx.roundRect(-seg.w * 0.5, -seg.h * 0.5, seg.w, seg.h, 16);
        ctx.fill();

        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.arc(-seg.w * 0.35, -seg.h * 0.22, 9, 0, Math.PI * 2);
        ctx.arc(-seg.w * 0.4, seg.h * 0.18, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    for (const s of shurikens) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;

      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(s.r, 0);
        ctx.lineTo(0, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const sl of slashes) {
      const alpha = sl.life / sl.maxLife;
      ctx.save();
      ctx.strokeStyle = `rgba(224, 242, 254, ${alpha})`;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, 72, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  let lastTime = performance.now();

  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (gameStarted) {
      update(dt);
      drawRiver();
      drawAttacks();
      drawCharacters();
    }
    requestAnimationFrame(gameLoop);
  }
  requestAnimationFrame(gameLoop);
});
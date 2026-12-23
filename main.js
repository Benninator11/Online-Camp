
import * as THREE from 'three';

import {
    createWorld,
    updateWorld,
    getTerrainHeight,
    collectResource
} from './world.js';

import {
    createPlayer,
    updatePlayer,
    getPlayerData,
    setPlayerLocked,
    getPlayer,
    createBuildingSystem,
    updateBuildingSystem,
    createNetwork,
    updateNetwork,
    hostWorld,
    joinWorld,
    sendPlayerUpdate,
    sendChatMessage,
    initializeAudio,
    playSound,
    updateAudio
} from './compat.js';


// ==========================================
// GAME CONFIGURATION
// ==========================================

const CONFIG = {
    gameName: 'Forest Survival',

    maxDelta: 0.05,

    dayLength: 900,

    initialTime: 0.35,

    fogDay: 0.0035,
    fogNight: 0.009,

    rainDensity: 2500,

    shadowMapSize: 2048,

    networkRate: 30
};


// ==========================================
// DOM REFERENCES
// ==========================================

const HAS_TOUCH_INPUT =
    Boolean(navigator.maxTouchPoints > 0) ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);

if (HAS_TOUCH_INPUT) {
    document.documentElement.classList.add('touch-device');
}

const DOM = {
    canvas: document.getElementById('scene-canvas'),
    hotbar: document.getElementById('hotbar'),
    touchJoystick: document.getElementById('touch-joystick'),
    touchJoystickKnob: document.getElementById('touch-joystick-knob'),
    touchCollect: document.getElementById('touch-collect'),
    touchJump: document.getElementById('touch-jump'),
    touchBuild: document.getElementById('touch-build'),

    mainMenu: document.getElementById('main-menu'),

    gameHUD: document.getElementById('game-hud'),

    loadingScreen: document.getElementById('loading-screen'),
    loadingProgress: document.getElementById('loading-progress'),
    loadingText: document.getElementById('loading-text'),

    playerName: document.getElementById('player-name'),

    hostButton: document.getElementById('host-world'),
    openJoin: document.getElementById('open-join'),
    joinButton: document.getElementById('join-world'),

    joinPanel: document.getElementById('join-panel'),
    joinCode: document.getElementById('join-code'),
    closeJoin: document.getElementById('close-join'),

    menuStatus: document.getElementById('menu-status'),

    connectionPanel: document.getElementById('connection-panel'),
    connectionCode: document.getElementById('connection-code'),
    copyCode: document.getElementById('copy-code'),
    connectionStatus: document.getElementById('connection-status'),
    playerCount: document.getElementById('player-count'),

    pauseButton: document.getElementById('pause-button'),
    pauseMenu: document.getElementById('pause-menu'),

    resumeButton: document.getElementById('resume-game'),
    leaveButton: document.getElementById('leave-game'),

    downloadSave: document.getElementById('download-save'),
    uploadSave: document.getElementById('upload-save'),
    saveInput: document.getElementById('save-file-input'),

    helpToggle: document.getElementById('help-toggle'),
    helpOverlay: document.getElementById('help-overlay'),
    closeHelp: document.getElementById('close-help'),

    chatInputContainer: document.getElementById('chat-input-container'),
    chatInput: document.getElementById('chat-input'),
    chatMessages: document.getElementById('chat-messages'),

    warmthBar: document.getElementById('warmth-bar'),
    warmthValue: document.getElementById('warmth-value'),

    energyBar: document.getElementById('energy-bar'),
    energyValue: document.getElementById('energy-value'),

    worldTime: document.getElementById('world-time'),
    weatherStatus: document.getElementById('weather-status'),

    notification: document.getElementById('game-notification'),

    splashText: document.getElementById('splash-text')
};


// ==========================================
// GAME STATE
// ==========================================

const STATE = {
    running: false,

    paused: false,

    initialized: false,

    isHost: false,

    playerName: 'Spieler',

    gameTime: CONFIG.initialTime,

    elapsed: 0,

    weather: 'clear',

    weatherTimer: 0,

    networkTimer: 0,

    frameCount: 0,

    lastFrame: 0,

    menuCameraAngle: 0,

    notificationTimer: 0,
    selectedInventoryKey: null,
    hotbarSignature: ''
};


// ==========================================
// THREE.JS CORE
// ==========================================

const scene = new THREE.Scene();

scene.background = new THREE.Color(0x8bd8d0);

scene.fog = new THREE.FogExp2(
    0x9bcfc2,
    0.0038
);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

camera.position.set(0, 12, 28);

const renderer = new THREE.WebGLRenderer({
    canvas: DOM.canvas,

    antialias: true,

    powerPreference: 'high-performance'
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 1.75)
);

renderer.setSize(
    window.innerWidth,
    window.innerHeight
);

renderer.shadowMap.enabled = true;

renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.outputColorSpace = THREE.SRGBColorSpace;

renderer.toneMapping = THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1.15;


// ==========================================
// LIGHTING
// ==========================================

const ambientLight = new THREE.HemisphereLight(
    0xc8f1f0,
    0x56703b,
    1.35
);

scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(
    0xffedc4,
    2.6
);

sunLight.position.set(80, 120, 60);

sunLight.castShadow = true;

sunLight.shadow.mapSize.width = CONFIG.shadowMapSize;

sunLight.shadow.mapSize.height = CONFIG.shadowMapSize;

sunLight.shadow.camera.left = -100;
sunLight.shadow.camera.right = 100;
sunLight.shadow.camera.top = 100;
sunLight.shadow.camera.bottom = -100;

sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 300;

sunLight.shadow.bias = -0.0002;

scene.add(sunLight);


// ==========================================
// SKY SYSTEM
// ==========================================

const skyGeometry = new THREE.SphereGeometry(
    450,
    32,
    24
);

const skyMaterial = new THREE.MeshBasicMaterial({
    color: 0x78d5d2,

    side: THREE.BackSide,

    fog: false
});

const sky = new THREE.Mesh(
    skyGeometry,
    skyMaterial
);

scene.add(sky);


// ==========================================
// SUN
// ==========================================

const sun = new THREE.Mesh(
    new THREE.SphereGeometry(7, 16, 16),

    new THREE.MeshBasicMaterial({
        color: 0xffe6a3
    })
);

scene.add(sun);


// ==========================================
// MOON
// ==========================================

const moon = new THREE.Mesh(
    new THREE.SphereGeometry(5, 16, 16),

    new THREE.MeshBasicMaterial({
        color: 0xdde5ee
    })
);

scene.add(moon);


// ==========================================
// WEATHER PARTICLES
// ==========================================

const rainGeometry = new THREE.BufferGeometry();

const rainPositions = new Float32Array(
    CONFIG.rainDensity * 3
);

for (let i = 0; i < CONFIG.rainDensity; i++) {

    rainPositions[i * 3] =
        (Math.random() - 0.5) * 180;

    rainPositions[i * 3 + 1] =
        Math.random() * 90;

    rainPositions[i * 3 + 2] =
        (Math.random() - 0.5) * 180;

}

rainGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(rainPositions, 3)
);

const rainMaterial = new THREE.PointsMaterial({
    color: 0xb9cbdc,

    size: 0.12,

    transparent: true,

    opacity: 0.6
});

const rainParticles = new THREE.Points(
    rainGeometry,
    rainMaterial
);

rainParticles.visible = false;

scene.add(rainParticles);


// ==========================================
// WORLD MODULES
// ==========================================

let world = null;

let player = null;

let building = null;

let network = null;


// ==========================================
// RANDOM SPLASH TEXT
// ==========================================

const SPLASHES = [
    'Welcome to the forest!',
    'Build something amazing!',
    'Nature is beautiful!',
    'Watch out for the rain!',
    'Explore the wilderness!',
    'Stay warm!',
    'Wood is useful!',
    'Adventure awaits!',
    'Multiplayer survival!',
    'The forest is alive!'
];

function updateSplashText() {

    const splash =
        SPLASHES[
            Math.floor(Math.random() * SPLASHES.length)
        ];

    DOM.splashText.textContent = splash;

}

updateSplashText();


// ==========================================
// LOADING SCREEN
// ==========================================

function updateLoadingProgress(progress, message) {

    DOM.loadingProgress.style.width =
        `${Math.max(0, Math.min(100, progress))}%`;

    DOM.loadingText.textContent = message;

}

function hideLoadingScreen() {

    DOM.loadingScreen.style.opacity = '0';

    setTimeout(() => {

        DOM.loadingScreen.classList.add('hidden');

        DOM.loadingScreen.style.opacity = '1';

    }, 500);

}


// ==========================================
// WORLD INITIALIZATION
// ==========================================

async function initializeGame() {

    if (STATE.initialized) return;

    updateLoadingProgress(10, 'Wald wird erstellt...');

    world = createWorld(scene);

    updateLoadingProgress(35, 'Spieler wird vorbereitet...');

    player = createPlayer(
        scene,
        camera,
        world,
        renderer
    );

    updateLoadingProgress(55, 'Bausystem wird geladen...');

    building = createBuildingSystem(
        scene,
        camera,
        world,
        player,
        renderer
    );

    updateLoadingProgress(75, 'Multiplayer wird vorbereitet...');

    network = createNetwork({
        scene,
        camera,
        player,
        world,
        onStatus: updateConnectionStatus,
        onPlayerCount: updatePlayerCount,
        onChat: addChatMessage
    });

    updateLoadingProgress(90, 'Fast fertig...');

    STATE.initialized = true;

    updateLoadingProgress(100, 'Bereit!');

}


// ==========================================
// MENU CAMERA
// ==========================================

function updateMenuCamera(delta) {

    if (STATE.running) return;

    STATE.menuCameraAngle += delta * 0.075;

    const angle = STATE.menuCameraAngle;

    const radius = 30;

    camera.position.set(
        Math.sin(angle) * radius,
        15 + Math.sin(angle * 0.5) * 2,
        Math.cos(angle) * radius
    );

    camera.lookAt(
        Math.sin(angle + 0.8) * 5,
        4,
        Math.cos(angle + 0.8) * 5
    );

}


// ==========================================
// DAY / NIGHT SYSTEM
// ==========================================

function updateDayNight(delta) {

    STATE.gameTime +=
        delta / CONFIG.dayLength;

    if (STATE.gameTime >= 1) {

        STATE.gameTime -= 1;

    }

    const angle =
        STATE.gameTime * Math.PI * 2;

    const sunHeight = Math.sin(angle);

    const sunX = Math.cos(angle);

    const daylight = THREE.MathUtils.smoothstep(
        sunHeight,
        -0.2,
        0.25
    );

    const night = 1 - daylight;

    sun.position.set(
        sunX * 150,
        sunHeight * 150,
        50
    );

    moon.position.set(
        -sunX * 120,
        -sunHeight * 120,
        -50
    );

    sun.visible = sunHeight > -0.1;

    moon.visible = sunHeight < 0.15;

    sunLight.intensity =
        THREE.MathUtils.lerp(0.12, 2.3, daylight);

    ambientLight.intensity =
        THREE.MathUtils.lerp(0.18, 1.35, daylight);

    const dayColor = new THREE.Color(0x78d5d2);

    const nightColor = new THREE.Color(0x101c32);

    const skyColor = nightColor.clone().lerp(
        dayColor,
        daylight
    );

    skyMaterial.color.copy(skyColor);

    scene.background.copy(skyColor);

    const fogColor = new THREE.Color(0x142032);

    const daytimeFog = new THREE.Color(0x9bcfc2);

    scene.fog.color.copy(
        fogColor.lerp(daytimeFog, daylight)
    );

    scene.fog.density = THREE.MathUtils.lerp(
        CONFIG.fogNight,
        CONFIG.fogDay,
        daylight
    );

    sunLight.color.setHSL(
        0.1,
        0.55,
        0.55 + daylight * 0.25
    );

    const totalMinutes =
        Math.floor(STATE.gameTime * 24 * 60);

    const hours =
        Math.floor(totalMinutes / 60);

    const minutes =
        totalMinutes % 60;

    DOM.worldTime.textContent =
        `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

}


// ==========================================
// WEATHER SYSTEM
// ==========================================

function updateWeather(delta) {

    STATE.weatherTimer += delta;

    if (STATE.weatherTimer > 120) {

        STATE.weatherTimer = 0;

        const random = Math.random();

        if (random < 0.15) {

            STATE.weather = 'rain';

        } else if (random < 0.35) {

            STATE.weather = 'fog';

        } else {

            STATE.weather = 'clear';

        }

    }

    const positions =
        rainGeometry.attributes.position.array;

    const rainActive =
        STATE.weather === 'rain';

    rainParticles.visible = rainActive;

    DOM.weatherStatus.textContent =
        STATE.weather === 'rain'
            ? 'Regen'
            : STATE.weather === 'fog'
                ? 'Nebel'
                : 'Sonnig';

    if (rainActive) {

        const playerPosition = camera.position;

        for (let i = 0; i < CONFIG.rainDensity; i++) {

            const index = i * 3;

            positions[index + 1] -=
                delta * 38;

            positions[index] +=
                delta * 1.5;

            if (
                positions[index + 1] <
                playerPosition.y - 5
            ) {

                positions[index + 1] =
                    playerPosition.y + 55;

                positions[index] =
                    playerPosition.x +
                    (Math.random() - 0.5) * 90;

                positions[index + 2] =
                    playerPosition.z +
                    (Math.random() - 0.5) * 90;

            }

        }

        rainGeometry.attributes.position.needsUpdate = true;

    }

    if (STATE.weather === 'fog') {

        scene.fog.density = THREE.MathUtils.lerp(
            scene.fog.density,
            0.035,
            delta * 0.3
        );

    }

}



const INVENTORY_ITEMS = [
    { key: 'sticks', label: 'Stock', icon: '🪵' },
    { key: 'branches', label: 'Äste', icon: '🌿' },
    { key: 'logs', label: 'Holz', icon: '🪵' },
    { key: 'stones', label: 'Stein', icon: '🪨' },
    { key: 'leaves', label: 'Blätter', icon: '🍃' },
    { key: 'moss', label: 'Moos', icon: '🌱' },
    { key: 'plantFibers', label: 'Fasern', icon: '🧶' }
];

function getInventoryItems() {
    const inventory = player?.player?.inventory ?? {};
    return INVENTORY_ITEMS
        .map(item => ({ ...item, count: Math.max(0, Number(inventory[item.key]) || 0) }))
        .filter(item => item.count > 0);
}

function updateHotbar() {
    if (!DOM.hotbar || !player?.player) return;
    const items = getInventoryItems();
    const signature = items.map(item => `${item.key}:${item.count}`).join('|')
        + `/${STATE.selectedInventoryKey || ''}`;
    if (signature === STATE.hotbarSignature) return;
    STATE.hotbarSignature = signature;

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 9; index++) {
        const item = items[index];
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'hotbar-slot' + (item && item.key === STATE.selectedInventoryKey ? ' selected' : '') + (!item ? ' empty' : '');
        slot.dataset.slot = String(index);
        slot.setAttribute('aria-label', item
            ? `${item.label}, ${item.count} Stück, Platz ${index + 1}`
            : `Leerer Inventarplatz ${index + 1}`);
        const number = document.createElement('span');
        number.className = 'slot-number';
        number.textContent = String(index + 1);
        slot.append(number);
        if (item) {
            const icon = document.createElement('span');
            icon.className = 'slot-icon';
            icon.textContent = item.icon;
            const name = document.createElement('span');
            name.className = 'slot-name';
            name.textContent = item.label;
            const count = document.createElement('span');
            count.className = 'slot-count';
            count.textContent = String(item.count);
            slot.append(icon, name, count);
        }
        fragment.append(slot);
    }
    DOM.hotbar.replaceChildren(fragment);
}

function selectInventorySlot(index) {
    const item = getInventoryItems()[index];
    if (!item) {
        STATE.selectedInventoryKey = null;
    } else {
        STATE.selectedInventoryKey = item.key;
    }
    STATE.hotbarSignature = '';
    updateHotbar();
}

function collectNearbyResource() {
    if (!STATE.running || STATE.paused || !world || !player?.player) return;
    const collected = collectResource(world, player.player.position, 3.5);
    if (!collected) {
        showNotification('Keine Ressource in der Nähe.');
        return;
    }
    const inventoryKey = ({
        stick: 'sticks',
        branch: 'branches',
        leaves: 'leaves',
        moss: 'moss',
        fiber: 'plantFibers',
        log: 'logs',
        stone: 'stones'
    })[collected.type];
    if (!inventoryKey) return;
    player.player.inventory[inventoryKey] = (player.player.inventory[inventoryKey] || 0) + collected.amount;
    STATE.hotbarSignature = '';
    updateHotbar();
    showNotification(`Gesammelt: ${collected.amount}x ${collected.type}`);
}

function setVirtualKey(key, pressed) {
    // player is the controller; the actual input state is player.player.keys.
    if (player?.player?.keys) player.player.keys[key] = pressed;
}

function clearVirtualMovement() {
    for (const key of ['w', 'a', 's', 'd']) setVirtualKey(key, false);
    setVirtualKey('space', false);
    if (DOM.touchJoystickKnob) DOM.touchJoystickKnob.style.transform = 'translate(0px, 0px)';
}

window.addEventListener('blur', clearVirtualMovement);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearVirtualMovement();
});

function installTouchControls() {
    const joystick = DOM.touchJoystick;
    const knob = DOM.touchJoystickKnob;
    if (!joystick || !knob) return;

    let pointerId = null;
    let touchId = null;
    const radius = 43;
    const applyJoystickPosition = (clientX, clientY) => {
        const rect = joystick.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const length = Math.hypot(dx, dy);
        if (length > radius) {
            dx = dx / length * radius;
            dy = dy / length * radius;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        setVirtualKey('a', dx < -10);
        setVirtualKey('d', dx > 10);
        setVirtualKey('w', dy < -10);
        setVirtualKey('s', dy > 10);
    };
    const updateJoystick = event => {
        if (pointerId !== event.pointerId) return;
        applyJoystickPosition(event.clientX, event.clientY);
    };
    const stopJoystick = event => {
        if (pointerId !== event.pointerId) return;
        pointerId = null;
        clearVirtualMovement();
    };

    if (HAS_TOUCH_INPUT) {
        joystick.addEventListener('touchstart', event => {
            if (touchId !== null || !STATE.running || STATE.paused) return;
            const touch = event.changedTouches[0];
            if (!touch) return;
            touchId = touch.identifier;
            applyJoystickPosition(touch.clientX, touch.clientY);
            event.preventDefault();
        }, { passive: false });
        window.addEventListener('touchmove', event => {
            if (touchId === null) return;
            const touch = [...event.changedTouches].find(item => item.identifier === touchId);
            if (!touch) return;
            applyJoystickPosition(touch.clientX, touch.clientY);
            event.preventDefault();
        }, { passive: false });
        const stopTouchJoystick = event => {
            if (touchId === null) return;
            if (![...event.changedTouches].some(item => item.identifier === touchId)) return;
            touchId = null;
            clearVirtualMovement();
        };
        window.addEventListener('touchend', stopTouchJoystick, { passive: true });
        window.addEventListener('touchcancel', stopTouchJoystick, { passive: true });
    } else {
        joystick.addEventListener('pointerdown', event => {
            if (pointerId !== null || !STATE.running || STATE.paused) return;
            pointerId = event.pointerId;
            try { joystick.setPointerCapture(pointerId); } catch {}
            updateJoystick(event);
            event.preventDefault();
        }, { passive: false });
        window.addEventListener('pointermove', updateJoystick, { passive: false });
        window.addEventListener('pointerup', stopJoystick);
        window.addEventListener('pointercancel', stopJoystick);
        joystick.addEventListener('lostpointercapture', () => {
            if (pointerId === null) return;
            pointerId = null;
            clearVirtualMovement();
        });
    }

    DOM.touchCollect?.addEventListener('click', collectNearbyResource);
    DOM.touchBuild?.addEventListener('click', () => {
        if (!STATE.running || STATE.paused) return;
        const placed = building?.placePiece?.();
        if (!placed) showNotification('Nicht genug Material oder kein gültiger Bauplatz.');
    });

    const pressJump = event => {
        if (!STATE.running || STATE.paused) return;
        event.preventDefault();
        DOM.touchJump?.setPointerCapture?.(event.pointerId);
        setVirtualKey('space', true);
    };
    const releaseJump = event => {
        event.preventDefault();
        setVirtualKey('space', false);
    };
    if (HAS_TOUCH_INPUT) {
        DOM.touchJump?.addEventListener('touchstart', event => {
            if (!STATE.running || STATE.paused) return;
            event.preventDefault();
            setVirtualKey('space', true);
        }, { passive: false });
        DOM.touchJump?.addEventListener('touchend', event => {
            event.preventDefault();
            setVirtualKey('space', false);
        }, { passive: false });
        DOM.touchJump?.addEventListener('touchcancel', () => setVirtualKey('space', false));
    } else {
        DOM.touchJump?.addEventListener('pointerdown', pressJump);
        DOM.touchJump?.addEventListener('pointerup', releaseJump);
        DOM.touchJump?.addEventListener('pointercancel', releaseJump);
        DOM.touchJump?.addEventListener('lostpointercapture', () => setVirtualKey('space', false));
    }

    DOM.hotbar?.addEventListener('click', event => {
        const slot = event.target.closest('.hotbar-slot');
        if (!slot) return;
        selectInventorySlot(Number(slot.dataset.slot));
    });
}

// ==========================================
// HUD UPDATE
// ==========================================

function updateHUD() {

    if (!player) return;
    updateHotbar();

    const data = getPlayerData(player);

    if (!data) return;

    const warmth = THREE.MathUtils.clamp(
        data.warmth ?? 100,
        0,
        100
    );

    const energy = THREE.MathUtils.clamp(
        data.energy ?? 100,
        0,
        100
    );

    DOM.warmthBar.style.width =
        `${warmth}%`;

    DOM.warmthValue.textContent =
        `${Math.round(warmth)}%`;

    DOM.energyBar.style.width =
        `${energy}%`;

    DOM.energyValue.textContent =
        `${Math.round(energy)}%`;

}


// ==========================================
// NOTIFICATIONS
// ==========================================

function showNotification(message, duration = 2500) {

    DOM.notification.textContent = message;

    DOM.notification.classList.remove('hidden');

    STATE.notificationTimer = duration;

}

function updateNotification(delta) {

    if (STATE.notificationTimer <= 0) return;

    STATE.notificationTimer -= delta * 1000;

    if (STATE.notificationTimer <= 0) {

        DOM.notification.classList.add('hidden');

    }

}


// ==========================================
// CHAT
// ==========================================

function addChatMessage(name, message) {

    const element = document.createElement('div');

    element.className = 'chat-message';

    const sender = document.createElement('strong');

    sender.textContent = `${name}: `;

    const content = document.createElement('span');

    content.textContent = message;

    element.append(sender, content);

    DOM.chatMessages.appendChild(element);

    while (DOM.chatMessages.children.length > 8) {

        DOM.chatMessages.firstElementChild.remove();

    }

    DOM.chatMessages.scrollTop =
        DOM.chatMessages.scrollHeight;

}

function openChat() {

    if (!STATE.running || STATE.paused) return;

    DOM.chatInputContainer.classList.remove('hidden');

    DOM.chatInput.focus();

    setPlayerLocked(false);

}

function closeChat() {

    DOM.chatInputContainer.classList.add('hidden');

    DOM.chatInput.blur();

    DOM.chatInput.value = '';

    if (!STATE.paused) {

        setPlayerLocked(true);

    }

}

DOM.chatInput.addEventListener('keydown', event => {

    if (event.key === 'Enter') {

        const message = DOM.chatInput.value.trim();

        if (message.length > 0) {

            sendChatMessage(
                message,
                STATE.playerName
            );

            addChatMessage(
                STATE.playerName,
                message
            );

        }

        closeChat();

    }

    if (event.key === 'Escape') {

        closeChat();

    }

});


// ==========================================
// CONNECTION STATUS
// ==========================================

function updateConnectionStatus(message) {

    DOM.connectionStatus.textContent = message;

    DOM.menuStatus.textContent = message;

}

function updatePlayerCount(count) {

    DOM.playerCount.textContent =
        `Spieler: ${count}`;

}


// ==========================================
// START GAME
// ==========================================

async function startGame() {

    if (!STATE.initialized) {

        await initializeGame();

    }

    STATE.running = true;

    STATE.paused = false;

    DOM.mainMenu.classList.add('hidden');

    DOM.gameHUD.classList.remove('hidden');

    DOM.connectionPanel.classList.remove('hidden');

    hideLoadingScreen();

    if (player) {

        setPlayerLocked(true);

    }

    showNotification('Willkommen im Wald!');

    initializeAudio();

}


// ==========================================
// HOST WORLD
// ==========================================

DOM.hostButton.addEventListener('click', async () => {

    STATE.playerName =
        DOM.playerName.value.trim() || 'Spieler';

    DOM.hostButton.disabled = true;

    updateConnectionStatus('Welt wird vorbereitet...');

    DOM.loadingScreen.classList.remove('hidden');

    try {

        await initializeGame();

        const result = await hostWorld({
            name: STATE.playerName
        });

        if (!result || !result.id) {

            throw new Error('Host-ID konnte nicht erstellt werden.');

        }

        STATE.isHost = true;

        DOM.connectionCode.textContent = result.id;

        await startGame();

    } catch (error) {

        console.error('Hosting error:', error);

        updateConnectionStatus(
            'Fehler: ' + error.message
        );

        DOM.loadingScreen.classList.add('hidden');

        DOM.hostButton.disabled = false;

    }

});


// ==========================================
// JOIN PANEL
// ==========================================

DOM.openJoin.addEventListener('click', () => {

    DOM.joinPanel.classList.remove('hidden');

    DOM.openJoin.classList.add('hidden');

    DOM.hostButton.classList.add('hidden');

});

DOM.closeJoin.addEventListener('click', () => {

    DOM.joinPanel.classList.add('hidden');

    DOM.openJoin.classList.remove('hidden');

    DOM.hostButton.classList.remove('hidden');

});


// ==========================================
// JOIN WORLD
// ==========================================

DOM.joinButton.addEventListener('click', async () => {

    const code = DOM.joinCode.value.trim();

    if (!code) {

        updateConnectionStatus('Bitte einen Beitrittscode eingeben.');

        return;

    }

    STATE.playerName =
        DOM.playerName.value.trim() || 'Spieler';

    DOM.joinButton.disabled = true;

    DOM.loadingScreen.classList.remove('hidden');

    updateConnectionStatus('Verbindung wird aufgebaut...');

    try {

        await initializeGame();

        const result = await joinWorld(
            code,
            {
                name: STATE.playerName
            }
        );

        if (!result || !result.connected) {

            throw new Error('Verbindung fehlgeschlagen.');

        }

        STATE.isHost = false;

        DOM.connectionCode.textContent = code;

        await startGame();

        showNotification('Erfolgreich verbunden!');

    } catch (error) {

        console.error('Join error:', error);

        updateConnectionStatus(
            'Verbindungsfehler: ' + error.message
        );

        DOM.loadingScreen.classList.add('hidden');

        DOM.joinButton.disabled = false;

    }

});


// ==========================================
// COPY CONNECTION CODE
// ==========================================

DOM.copyCode.addEventListener('click', async () => {

    const code = DOM.connectionCode.textContent;

    try {

        await navigator.clipboard.writeText(code);

        DOM.copyCode.textContent = 'Kopiert!';

        setTimeout(() => {

            DOM.copyCode.textContent = 'Code kopieren';

        }, 1500);

    } catch {

        showNotification('Kopieren nicht möglich.');

    }

});


// ==========================================
// PAUSE SYSTEM
// ==========================================

function pauseGame() {

    if (!STATE.running || STATE.paused) return;

    STATE.paused = true;

    DOM.pauseMenu.classList.remove('hidden');

    clearVirtualMovement();
    setVirtualKey('space', false);
    setPlayerLocked(false);

}

function resumeGame() {

    STATE.paused = false;

    DOM.pauseMenu.classList.add('hidden');

    setPlayerLocked(true);

}

DOM.pauseButton.addEventListener('click', pauseGame);

DOM.resumeButton.addEventListener('click', resumeGame);


// ==========================================
// HELP MENU
// ==========================================

function toggleHelp() {

    DOM.helpOverlay.classList.toggle('hidden');

    if (!DOM.helpOverlay.classList.contains('hidden')) {

        setPlayerLocked(false);

    } else if (!STATE.paused) {

        setPlayerLocked(true);

    }

}

DOM.helpToggle.addEventListener('click', toggleHelp);

DOM.closeHelp.addEventListener('click', () => {

    DOM.helpOverlay.classList.add('hidden');

    if (!STATE.paused) {

        setPlayerLocked(true);

    }

});


// ==========================================
// SAVEGAME DOWNLOAD
// ==========================================

DOM.downloadSave.addEventListener('click', async () => {

    try {

        const { exportSavegame } =
            await import('./compat.js');

        const savegame = await exportSavegame();

        const blob = new Blob(
            [JSON.stringify(savegame, null, 2)],
            {
                type: 'application/json'
            }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');

        link.href = url;

        link.download = 'savegame.json';

        link.click();

        URL.revokeObjectURL(url);

        showNotification('Savegame heruntergeladen!');

    } catch (error) {

        console.error(error);

        showNotification('Savegame konnte nicht exportiert werden.');

    }

});


// ==========================================
// SAVEGAME UPLOAD
// ==========================================

DOM.uploadSave.addEventListener('click', () => {

    DOM.saveInput.click();

});

DOM.saveInput.addEventListener('change', async event => {

    const file = event.target.files?.[0];

    if (!file) return;

    try {

        const text = await file.text();

        const savegame = JSON.parse(text);

        if (
            !savegame ||
            typeof savegame !== 'object' ||
            Array.isArray(savegame)
        ) {

            throw new Error('Ungültiges Savegame.');

        }

        const { importSavegame } =
            await import('./compat.js');

        await importSavegame(savegame);

        showNotification('Savegame erfolgreich geladen!');

    } catch (error) {

        console.error(error);

        showNotification(
            'Fehler beim Laden: ' + error.message
        );

    }

    DOM.saveInput.value = '';

});


// ==========================================
// LEAVE GAME
// ==========================================

DOM.leaveButton.addEventListener('click', () => {

    window.location.reload();

});


// ==========================================
// KEYBOARD INPUT
// ==========================================

document.addEventListener('keydown', event => {

    if (!STATE.running) return;

    if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement ||
        event.target?.isContentEditable
    ) {

        return;

    }

    if (event.code === 'Escape') {

        if (!DOM.helpOverlay.classList.contains('hidden')) {

            DOM.helpOverlay.classList.add('hidden');

            if (!STATE.paused) {

                setPlayerLocked(true);

            }

            return;

        }

        if (DOM.chatInputContainer.classList.contains('hidden')) {

            if (STATE.paused) {

                resumeGame();

            } else {

                pauseGame();

            }

        }

    }

    if (event.code === 'KeyE' && !STATE.paused) {
        collectNearbyResource();
    }

    if (/^Digit[1-9]$/.test(event.code)) {
        selectInventorySlot(Number(event.code.slice(-1)) - 1);
    }

    if (event.code === 'Enter') {

        if (DOM.chatInputContainer.classList.contains('hidden')) {

            openChat();

        }

    }

    if (event.code === 'KeyH') {

        toggleHelp();

    }

});


// ==========================================
// WINDOW RESIZE
// ==========================================

window.addEventListener('resize', () => {

    camera.aspect =
        window.innerWidth / window.innerHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );

    renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, 1.75)
    );

});


// ==========================================
// GAME LOOP
// ==========================================

function gameLoop(timestamp) {

    requestAnimationFrame(gameLoop);

    let delta = 0;

    if (STATE.lastFrame > 0) {

        delta = (timestamp - STATE.lastFrame) / 1000;

    }

    STATE.lastFrame = timestamp;

    delta = Math.min(delta, CONFIG.maxDelta);

    STATE.elapsed += delta;

    STATE.frameCount++;

    // MENU CAMERA

    if (!STATE.running) {

        updateMenuCamera(delta);

        renderer.render(scene, camera);

        return;

    }

    // PAUSE

    if (STATE.paused) {

        renderer.render(scene, camera);

        return;

    }

    // PLAYER

    updatePlayer(
        player,
        delta,
        STATE.weather,
        STATE.gameTime
    );

    // WORLD

    updateWorld(
        world,
        delta,
        STATE.elapsed
    );

    // BUILDING

    updateBuildingSystem(
        building,
        delta
    );

    // TIME

    updateDayNight(delta);

    // WEATHER

    updateWeather(delta);

    // NETWORK

    STATE.networkTimer += delta;

    if (
        STATE.networkTimer >=
        1 / CONFIG.networkRate
    ) {

        STATE.networkTimer = 0;

        sendPlayerUpdate(
            getPlayerData(player)
        );

    }

    updateNetwork(
        network,
        delta
    );

    // AUDIO

    updateAudio(
        camera.position,
        STATE.weather,
        delta
    );

    // HUD

    updateHUD();

    updateNotification(delta);

    // RENDER

    renderer.render(scene, camera);

}

installTouchControls();
requestAnimationFrame(gameLoop);


// ==========================================
// STARTUP
// ==========================================

console.log(
    '%c FOREST SURVIVAL ',
    'background:#385d32;color:white;font-size:20px;font-weight:bold;padding:10px;'
);

console.log(
    'Forest Survival Engine initialized.'
);

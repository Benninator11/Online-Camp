
import * as THREE from 'three';
import { getTerrainHeight } from './world.js';

const PLAYER_HEIGHT = 1.75;
const PLAYER_RADIUS = 0.35;
const WALK_SPEED = 4.5;
const SPRINT_SPEED = 7.2;
const JUMP_FORCE = 6.2;
const GRAVITY = 18;

const clamp = (value, min, max) =>
    Math.max(min, Math.min(max, value));

export function createPlayer(scene, camera, world, renderer, options = {}) {
    const player = {
        position: world.spawnPoint
            ? world.spawnPoint.clone()
            : new THREE.Vector3(0, 5, 0),

        velocity: new THREE.Vector3(),
        direction: new THREE.Vector3(),
        forward: new THREE.Vector3(),
        right: new THREE.Vector3(),

        yaw: 0,
        pitch: 0,

        grounded: false,
        sprinting: false,
        moving: false,

        stamina: 100,
        warmth: 100,
        inventory: {
            sticks: 0, branches: 0, leaves: 0, moss: 0,
            stones: 0, logs: 0, plantFibers: 0
        },

        health: 100,
        alive: true,

        selectedTool: 'hand',
        isChopping: false,
        isBuilding: false,

        keys: {},
        mouseLocked: false,

        camera,
        scene,
        world,
        renderer
    };

    // --------------------------------------------------
    // Kamera und Maussteuerung
    // --------------------------------------------------

    camera.position.copy(player.position);
    camera.position.y += PLAYER_HEIGHT;

    camera.rotation.order = 'YXZ';

    const canvas = renderer?.domElement;

    function requestPointerLock() {
        if (canvas && document.pointerLockElement !== canvas) {
            canvas.requestPointerLock?.();
        }
    }

    function onPointerLockChange() {
        player.mouseLocked =
            document.pointerLockElement === canvas;
    }

    function applyLookDelta(deltaX, deltaY, sensitivity = 0.0022) {
        player.yaw -= deltaX * sensitivity;
        player.pitch -= deltaY * sensitivity;
        player.pitch = clamp(
            player.pitch,
            -Math.PI / 2 + 0.05,
            Math.PI / 2 - 0.05
        );
        camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    }

    function onMouseMove(event) {
        if (!player.mouseLocked) return;
        applyLookDelta(event.movementX, event.movementY);
    }

    let touchLookPointer = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    function onTouchLookStart(event) {
        // On touch-capable tablets, pointerType is not consistently reported
        // as "touch" by every browser. Use the device capability as fallback.
        const touchLike = event.pointerType === 'touch' ||
            (navigator.maxTouchPoints > 0 && event.pointerType !== 'mouse');
        if (!touchLike || touchLookPointer !== null) return;
        if (event.target?.closest?.('#touch-joystick, .touch-actions, .hotbar, button, input')) return;
        touchLookPointer = event.pointerId;
        lastTouchX = event.clientX;
        lastTouchY = event.clientY;
        try { canvas?.setPointerCapture(event.pointerId); } catch {}
        event.preventDefault();
    }

    function onTouchLookMove(event) {
        if (event.pointerId !== touchLookPointer) return;
        const dx = event.clientX - lastTouchX;
        const dy = event.clientY - lastTouchY;
        lastTouchX = event.clientX;
        lastTouchY = event.clientY;
        applyLookDelta(dx, dy, 0.0042);
        event.preventDefault();
    }

    function onTouchLookEnd(event) {
        if (event.pointerId !== touchLookPointer) return;
        touchLookPointer = null;
    }

    // --------------------------------------------------
    // Tastatursteuerung
    // --------------------------------------------------

    function isTextEntryTarget(target) {
        return target instanceof HTMLElement && (
            target.isContentEditable ||
            Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
        );
    }

    function onKeyDown(event) {
        if (isTextEntryTarget(event.target)) return;
        const key = event.key.toLowerCase();
        player.keys[key] = true;

        if (
            [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
                .includes(key)
        ) {
            event.preventDefault();
        }
    }

    function onKeyUp(event) {
        player.keys[event.key.toLowerCase()] = false;
    }

    function clearPlayerKeys() {
        for (const key of Object.keys(player.keys)) player.keys[key] = false;
        touchLookPointer = null;
    }

    function onVisibilityChange() {
        if (document.hidden) clearPlayerKeys();
    }

    function onCanvasClick() {
        if (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches) return;
        requestPointerLock();
    }

    if (navigator.maxTouchPoints > 0) {
        let activeTouchId = null;
        canvas?.addEventListener('touchstart', event => {
            if (activeTouchId !== null) return;
            if (event.target?.closest?.('#touch-joystick, .touch-actions, .hotbar, button, input')) return;
            const touch = event.changedTouches[0];
            if (!touch) return;
            activeTouchId = touch.identifier;
            lastTouchX = touch.clientX;
            lastTouchY = touch.clientY;
            event.preventDefault();
        }, { passive: false });

        window.addEventListener('touchmove', event => {
            if (activeTouchId === null) return;
            const touch = [...event.changedTouches].find(item => item.identifier === activeTouchId);
            if (!touch) return;
            const dx = touch.clientX - lastTouchX;
            const dy = touch.clientY - lastTouchY;
            lastTouchX = touch.clientX;
            lastTouchY = touch.clientY;
            applyLookDelta(dx, dy, 0.0042);
            event.preventDefault();
        }, { passive: false });

        const stopTouchLook = event => {
            if (activeTouchId === null) return;
            if (![...event.changedTouches].some(item => item.identifier === activeTouchId)) return;
            activeTouchId = null;
        };
        window.addEventListener('touchend', stopTouchLook, { passive: true });
        window.addEventListener('touchcancel', stopTouchLook, { passive: true });
    } else {
        canvas?.addEventListener('pointerdown', onTouchLookStart, { passive: false });
        window.addEventListener('pointermove', onTouchLookMove, { passive: false });
        canvas?.addEventListener('pointerup', onTouchLookEnd);
        canvas?.addEventListener('pointercancel', onTouchLookEnd);
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearPlayerKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener(
        'pointerlockchange',
        onPointerLockChange
    );
    document.addEventListener('mousemove', onMouseMove);

    canvas?.addEventListener('click', onCanvasClick);

    // --------------------------------------------------
    // First-Person-Hände
    // --------------------------------------------------

    const hands = new THREE.Group();
    hands.name = 'playerHands';
    camera.add(hands);

    const skinMaterial = new THREE.MeshStandardMaterial({
        color: 0xc68d68,
        roughness: 0.9
    });

    const sleeveMaterial = new THREE.MeshStandardMaterial({
        color: 0x465b42,
        roughness: 1
    });

    const handGeometry = new THREE.BoxGeometry(
        0.16,
        0.22,
        0.28
    );

    const sleeveGeometry = new THREE.BoxGeometry(
        0.19,
        0.25,
        0.36
    );

    function createArm(side) {
        const arm = new THREE.Group();

        const sleeve = new THREE.Mesh(
            sleeveGeometry,
            sleeveMaterial
        );

        sleeve.position.z = 0.02;

        const hand = new THREE.Mesh(
            handGeometry,
            skinMaterial
        );

        hand.position.set(0, -0.015, -0.17);

        arm.add(sleeve, hand);

        arm.position.set(
            side === 'left' ? -0.31 : 0.31,
            -0.34,
            -0.52
        );

        hands.add(arm);

        return arm;
    }

    const leftArm = createArm('left');
    const rightArm = createArm('right');

    // Hände sind Teil der Kamera und werden nicht von der
    // normalen Weltbeleuchtung abhängig gemacht.
    hands.traverse(object => {
        if (object.isMesh) {
            object.renderOrder = 10;
            object.frustumCulled = false;
        }
    });

    // --------------------------------------------------
    // Werkzeugmodelle
    // --------------------------------------------------

    const toolGroup = new THREE.Group();
    toolGroup.position.set(0.13, -0.25, -0.42);
    hands.add(toolGroup);

    const woodMaterial = new THREE.MeshStandardMaterial({
        color: 0x80502e,
        roughness: 1
    });

    const stoneMaterial = new THREE.MeshStandardMaterial({
        color: 0x777b7b,
        roughness: 1
    });

    const metalMaterial = new THREE.MeshStandardMaterial({
        color: 0x777f82,
        roughness: 0.65,
        metalness: 0.35
    });

    function createAxe() {
        const axe = new THREE.Group();

        const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.035, 0.62, 7),
            woodMaterial
        );

        handle.rotation.z = -0.15;
        handle.position.y = -0.1;

        const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.25, 0.17, 0.09),
            stoneMaterial
        );

        head.position.set(0, 0.18, 0);
        head.rotation.z = -0.12;

        axe.add(handle, head);
        return axe;
    }

    function createHammer() {
        const hammer = new THREE.Group();

        const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.03, 0.45, 7),
            woodMaterial
        );

        const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.23, 0.12, 0.12),
            metalMaterial
        );

        head.position.y = 0.23;

        hammer.add(handle, head);
        return hammer;
    }

    function createTorch() {
        const torch = new THREE.Group();

        const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.035, 0.48, 7),
            woodMaterial
        );

        const flame = new THREE.Mesh(
            new THREE.ConeGeometry(0.09, 0.24, 7),
            new THREE.MeshBasicMaterial({
                color: 0xff9d32
            })
        );

        flame.position.y = 0.32;

        const light = new THREE.PointLight(
            0xffa64a,
            1.5,
            5
        );

        light.position.y = 0.35;

        torch.add(handle, flame, light);
        return torch;
    }

    const tools = {
        hand: null,
        axe: createAxe(),
        hammer: createHammer(),
        torch: createTorch()
    };

    function equipTool(toolName) {
        if (!Object.hasOwn(tools, toolName)) return;

        toolGroup.clear();
        player.selectedTool = toolName;

        const tool = tools[toolName];

        if (tool) {
            toolGroup.add(tool);
            tool.visible = true;
        }

        toolGroup.visible = Boolean(tool);
    }

    equipTool('hand');

    // --------------------------------------------------
    // Bewegung und Kollision mit dem Gelände
    // --------------------------------------------------

    function getGroundHeight(x, z) {
        const height = getTerrainHeight(x, z);

        return Number.isFinite(height) ? height : 0;
    }

    function updateDirection() {
        player.forward.set(
            -Math.sin(player.yaw),
            0,
            -Math.cos(player.yaw)
        ).normalize();

        player.right.set(
            Math.cos(player.yaw),
            0,
            -Math.sin(player.yaw)
        ).normalize();
    }

    function updateMovement(delta) {
        const keys = player.keys;

        const forwardInput =
            Number(Boolean(keys.w) || Boolean(keys.arrowup)) -
            Number(Boolean(keys.s) || Boolean(keys.arrowdown));

        const sideInput =
            Number(Boolean(keys.d) || Boolean(keys.arrowright)) -
            Number(Boolean(keys.a) || Boolean(keys.arrowleft));

        updateDirection();

        player.direction.set(0, 0, 0);

        player.direction.addScaledVector(
            player.forward,
            forwardInput
        );

        player.direction.addScaledVector(
            player.right,
            sideInput
        );

        player.moving = player.direction.lengthSq() > 0;

        if (player.moving) {
            player.direction.normalize();
        }

        player.sprinting =
            Boolean(keys.shift) &&
            player.moving &&
            player.stamina > 1;

        let speed = player.sprinting
            ? SPRINT_SPEED
            : WALK_SPEED;

        if (player.sprinting) {
            player.stamina = Math.max(
                0,
                player.stamina - 22 * delta
            );
        } else {
            player.stamina = Math.min(
                100,
                player.stamina + 12 * delta
            );
        }

        const targetVelocityX =
            player.direction.x * speed;

        const targetVelocityZ =
            player.direction.z * speed;

        const acceleration = player.grounded ? 14 : 5;

        player.velocity.x = THREE.MathUtils.damp(
            player.velocity.x,
            targetVelocityX,
            acceleration,
            delta
        );

        player.velocity.z = THREE.MathUtils.damp(
            player.velocity.z,
            targetVelocityZ,
            acceleration,
            delta
        );

        // Springen
        if (
            (keys[' '] || keys.space) &&
            player.grounded
        ) {
            player.velocity.y = JUMP_FORCE;
            player.grounded = false;
        }

        // Schwerkraft
        player.velocity.y -= GRAVITY * delta;

        player.position.x += player.velocity.x * delta;
        player.position.y += player.velocity.y * delta;
        player.position.z += player.velocity.z * delta;

        // Einfache Geländekollision
        const groundY = getGroundHeight(
            player.position.x,
            player.position.z
        );

        const minimumY = groundY + PLAYER_RADIUS;

        if (player.position.y <= minimumY) {
            player.position.y = minimumY;
            player.velocity.y = 0;
            player.grounded = true;
        } else {
            player.grounded = false;
        }

        camera.position.set(
            player.position.x,
            player.position.y + PLAYER_HEIGHT - PLAYER_RADIUS,
            player.position.z
        );
    }

    // --------------------------------------------------
    // Animation der Hände
    // --------------------------------------------------

    let animationTime = 0;

    function updateHands(delta) {
        animationTime += delta;

        const walkAmount = player.moving ? 1 : 0;
        const sprintAmount = player.sprinting ? 1 : 0;

        const swing = Math.sin(animationTime * 9);

        leftArm.position.y =
            -0.34 + swing * 0.025 * walkAmount;

        rightArm.position.y =
            -0.34 - swing * 0.025 * walkAmount;

        leftArm.rotation.x =
            swing * 0.07 * walkAmount;

        rightArm.rotation.x =
            -swing * 0.07 * walkAmount;

        const sprintBob = sprintAmount * 0.035;

        hands.position.y =
            Math.sin(animationTime * 18) * sprintBob;

        // Kleine Bewegung beim Arbeiten
        if (player.isChopping) {
            toolGroup.rotation.x =
                Math.sin(animationTime * 15) * 0.35 - 0.3;
        } else {
            toolGroup.rotation.x = 0;
        }
    }

    // --------------------------------------------------
    // Statuswerte
    // --------------------------------------------------

    function updateSurvival(delta, environment = {}) {
        const temperature = environment.temperature ?? 20;
        const nearFire = Boolean(environment.nearFire);
        const raining = Boolean(environment.raining);

        if (nearFire) {
            player.warmth = Math.min(
                100,
                player.warmth + 8 * delta
            );
        } else {
            let warmthLoss = temperature < 10 ? 1.8 : 0.25;

            if (raining) warmthLoss += 0.8;

            player.warmth = Math.max(
                0,
                player.warmth - warmthLoss * delta
            );
        }

        // Kälte beeinflusst die Ausdauerregeneration.
        if (player.warmth < 25 && !player.sprinting) {
            player.stamina = Math.max(
                0,
                player.stamina - 1.5 * delta
            );
        }
    }

    // --------------------------------------------------
    // Öffentliche Funktionen
    // --------------------------------------------------

    function update(delta, environment = {}) {
        if (!player.alive) return;

        delta = Math.min(delta, 0.05);

        updateMovement(delta);
        updateHands(delta);
        updateSurvival(delta, environment);
    }

    function getNetworkState() {
        return {
            x: player.position.x,
            y: player.position.y,
            z: player.position.z,
            yaw: player.yaw,
            pitch: player.pitch,
            moving: player.moving,
            sprinting: player.sprinting,
            tool: player.selectedTool
        };
    }

    function setPosition(x, y, z) {
        player.position.set(x, y, z);
        player.velocity.set(0, 0, 0);

        camera.position.set(
            x,
            y + PLAYER_HEIGHT - PLAYER_RADIUS,
            z
        );
    }

    function setRotation(yaw, pitch = 0) {
        player.yaw = yaw;
        player.pitch = clamp(
            pitch,
            -Math.PI / 2 + 0.05,
            Math.PI / 2 - 0.05
        );

        camera.rotation.set(
            player.pitch,
            player.yaw,
            0,
            'YXZ'
        );
    }

    function setWorking(isWorking) {
        player.isChopping = Boolean(isWorking);
    }

    function destroy() {
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', clearPlayerKeys);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener(
            'pointerlockchange',
            onPointerLockChange
        );
        document.removeEventListener('mousemove', onMouseMove);

        canvas?.removeEventListener('click', onCanvasClick);
        canvas?.removeEventListener('pointerdown', onTouchLookStart);
        window.removeEventListener('pointermove', onTouchLookMove);
        canvas?.removeEventListener('pointerup', onTouchLookEnd);
        canvas?.removeEventListener('pointercancel', onTouchLookEnd);

        camera.remove(hands);

        hands.traverse(object => {
            if (object.isMesh) {
                object.geometry?.dispose();
                // Materialien werden von dieser Spielerinstanz
                // verwendet und hier ebenfalls freigegeben.
            }
        });

        skinMaterial.dispose();
        sleeveMaterial.dispose();
        woodMaterial.dispose();
        stoneMaterial.dispose();
        metalMaterial.dispose();
    }

    return {
        player,
        update,
        equipTool,
        getNetworkState,
        setPosition,
        setRotation,
        setWorking,
        requestPointerLock,
        destroy
    };
}

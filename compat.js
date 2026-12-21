import { createPlayer as createPlayerCore } from './player.js';
import { createBuilding } from './building.js';
import { Multiplayer } from './network.js';
import { GameAudio } from './audio.js';

let activePlayer = null;
let activeNetwork = null;
let activeAudio = null;

export function createPlayer(scene, camera, world, renderer) {
    activePlayer = createPlayerCore(scene, camera, world, renderer);
    return activePlayer;
}

export function updatePlayer(controller, delta, weather = 'clear') {
    controller?.update(delta, {
        temperature: weather === 'snow' ? -2 : weather === 'rain' ? 8 : 20,
        raining: weather === 'rain' || weather === 'storm'
    });
}

export function getPlayerData(controller) {
    const p = controller?.player;
    if (!p) return null;
    return {
        ...controller.getNetworkState(),
        warmth: p.warmth,
        stamina: p.stamina,
        energy: p.stamina,
        health: p.health
    };
}

export function setPlayerLocked(locked) {
    if (locked) activePlayer?.requestPointerLock();
    else if (document.pointerLockElement) document.exitPointerLock?.();
}

export function getPlayer() {
    return activePlayer?.player ?? null;
}

export function createBuildingSystem(scene, camera, world, player, renderer) {
    const state = player?.player ?? player;
    const inventory = state?.inventory ?? {};
    return createBuilding(scene, camera, world, state, inventory, renderer);
}

export function updateBuildingSystem(system) {
    system?.update();
}

export function createNetwork(options = {}) {
    activeNetwork = new Multiplayer(options.scene, options.player, {
        playerName: options.playerName || 'Überlebender',
        onConnectionChange: event => options.onStatus?.(
            event.error ? 'Fehler: ' + event.error :
            event.connected ? 'Verbunden' : 'Nicht verbunden'
        ),
        onPlayerJoin: () => options.onPlayerCount?.(1 + (activeNetwork?.remotePlayers.size ?? 0)),
        onPlayerLeave: () => options.onPlayerCount?.(1 + (activeNetwork?.remotePlayers.size ?? 0)),
        onChatMessage: message => options.onChat?.(message.name, message.text)
    });
    return activeNetwork;
}

export async function hostWorld(options = {}) {
    if (!activeNetwork) throw new Error('Netzwerk wurde nicht initialisiert.');
    activeNetwork.playerName = options.name || 'Überlebender';
    const result = await activeNetwork.hostWorld();
    return { ...result, id: result.code };
}

export async function joinWorld(code, options = {}) {
    if (!activeNetwork) throw new Error('Netzwerk wurde nicht initialisiert.');
    activeNetwork.playerName = options.name || 'Überlebender';
    const result = await activeNetwork.joinWorld(code);
    return { ...result, connected: activeNetwork.isConnected };
}

export function updateNetwork(network, delta) {
    network?.update(delta, network.lastElapsed = (network.lastElapsed || 0) + delta);
}

export function sendPlayerUpdate() {
    activeNetwork?.sendPlayerState();
}

export function sendChatMessage(message) {
    activeNetwork?.sendChat(message);
}

export function initializeAudio() {
    if (!activeAudio) activeAudio = new GameAudio();
    activeAudio.init().catch(error => console.warn('Audio konnte nicht gestartet werden:', error));
}

export function playSound(name) {
    if (!activeAudio) return;
    if (name === 'chop') activeAudio.playChop();
    else if (name === 'build') activeAudio.playBuild();
    else if (name === 'hammer') activeAudio.playHammer();
}

export function updateAudio(position, weather, delta) {
    if (!activeAudio?.initialized) return;
    activeAudio.setListenerPosition(position.x, position.y, position.z);
    activeAudio.updateFootsteps(delta, false, false);
    if (weather === 'rain' || weather === 'storm') activeAudio.startRain();
    else activeAudio.stopRain();
}

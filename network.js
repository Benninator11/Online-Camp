
import * as THREE from 'three';
// PeerJS is loaded as its official standalone browser build before main.js.
const Peer = window.peerjs?.Peer || window.Peer;

function getPeerConstructor() {
    if (typeof Peer !== 'function') {
        throw new Error('PeerJS konnte nicht geladen werden. Bitte Seite neu laden.');
    }
    return Peer;
}

const UPDATE_INTERVAL = 40;
const INTERPOLATION_SPEED = 12;
const MAX_MESSAGE_LENGTH = 300;

export class Multiplayer {
    constructor(scene, localPlayer, options = {}) {
        this.scene = scene;
        this.localPlayer = localPlayer;

        this.playerName = options.playerName || 'Überlebender';

        this.peer = null;
        this.connections = new Map();
        this.remotePlayers = new Map();

        this.isHost = false;
        this.isConnected = false;
        this.joinCode = null;

        this.lastUpdate = 0;
        this.lastCleanup = 0;

        this.onPlayerJoin = options.onPlayerJoin || (() => {});
        this.onPlayerLeave = options.onPlayerLeave || (() => {});
        this.onChatMessage = options.onChatMessage || (() => {});
        this.onConnectionChange = options.onConnectionChange || (() => {});
        this.onWorldAction = options.onWorldAction || (() => {});

        this.pendingMessages = [];
    }

    // --------------------------------------------------
    // Hilfsfunktionen
    // --------------------------------------------------

    generateCode(length = 6) {
        const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

        let code = '';

        for (let i = 0; i < length; i++) {
            code += characters[
                Math.floor(Math.random() * characters.length)
            ];
        }

        return code;
    }

    getPeerId(code) {
        return `forest-survival-${code.toUpperCase()}`;
    }

    emit(type, data = {}) {
        const message = {
            type,
            data,
            sender: this.peer?.id,
            timestamp: Date.now()
        };

        if (this.isHost) {
            for (const connection of this.connections.values()) {
                if (connection.open) {
                    connection.send(message);
                }
            }
        } else {
            const host = this.connections.values().next().value;

            if (host?.open) {
                host.send(message);
            }
        }
    }

    // --------------------------------------------------
    // Welt hosten
    // --------------------------------------------------

    async hostWorld() {
        this.isHost = true;

        const code = this.generateCode();
        this.joinCode = code;

        return new Promise((resolve, reject) => {
            this.peer = new (getPeerConstructor())(this.getPeerId(code));

            this.peer.on('open', id => {
                this.isConnected = true;

                this.onConnectionChange({
                    connected: true,
                    host: true,
                    code,
                    id
                });

                resolve({
                    code,
                    peerId: id
                });
            });

            this.peer.on('connection', connection => {
                this.handleConnection(connection);
            });

            this.peer.on('error', error => {
                console.error('PeerJS-Fehler:', error);

                this.onConnectionChange({
                    connected: false,
                    error: error.message
                });

                reject(error);
            });

            this.peer.on('disconnected', () => {
                this.isConnected = false;

                this.onConnectionChange({
                    connected: false,
                    reason: 'Verbindung getrennt'
                });
            });
        });
    }

    // --------------------------------------------------
    // Welt beitreten
    // --------------------------------------------------

    async joinWorld(code) {
        const cleanCode = code
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '');

        if (cleanCode.length !== 6) {
            throw new Error('Der Beitrittscode muss 6 Zeichen haben.');
        }

        this.isHost = false;
        this.joinCode = cleanCode;

        return new Promise((resolve, reject) => {
            this.peer = new (getPeerConstructor())();

            this.peer.on('open', () => {
                const connection = this.peer.connect(
                    this.getPeerId(cleanCode),
                    {
                        reliable: true,
                        serialization: 'json'
                    }
                );

                const timeout = setTimeout(() => {
                    reject(
                        new Error('Der Host antwortet nicht.')
                    );
                }, 15000);

                connection.on('open', () => {
                    clearTimeout(timeout);

                    this.handleConnection(connection);

                    this.isConnected = true;

                    this.onConnectionChange({
                        connected: true,
                        host: false,
                        code: cleanCode
                    });

                    resolve({
                        code: cleanCode
                    });

                    this.sendPlayerInfo();
                });

                connection.on('error', error => {
                    clearTimeout(timeout);
                    reject(error);
                });
            });

            this.peer.on('error', error => {
                reject(error);
            });
        });
    }

    // --------------------------------------------------
    // Verbindung verwalten
    // --------------------------------------------------

    handleConnection(connection) {
        const peerId = connection.peer;

        this.connections.set(peerId, connection);

        connection.on('open', () => {
            if (this.isHost) {
                this.sendTo(connection, 'welcome', {
                    hostName: this.playerName,
                    hostState: this.localPlayer.getNetworkState?.()
                });

                this.sendTo(connection, 'player-list', {
                    players: [...this.remotePlayers.values()].map(
                        player => ({
                            id: player.id,
                            name: player.name,
                            state: player.targetState
                        })
                    )
                });
            }

            this.onPlayerJoin({
                id: peerId
            });
        });

        connection.on('data', message => {
            this.handleMessage(peerId, message);
        });

        connection.on('close', () => {
            this.connections.delete(peerId);
            this.removeRemotePlayer(peerId);

            this.onPlayerLeave({
                id: peerId
            });
        });

        connection.on('error', error => {
            console.warn('Verbindungsfehler:', error);
        });
    }

    sendTo(connection, type, data = {}) {
        if (!connection?.open) return;

        connection.send({
            type,
            data,
            sender: this.peer?.id,
            timestamp: Date.now()
        });
    }

    // --------------------------------------------------
    // Nachrichten empfangen
    // --------------------------------------------------

    handleMessage(peerId, message) {
        if (!message || typeof message !== 'object') return;

        const { type, data } = message;

        if (!type || !data) return;

        switch (type) {
            case 'welcome':
                this.createRemotePlayer(
                    peerId,
                    data.hostName || 'Host'
                );

                break;

            case 'player-list':
                for (const player of data.players ?? []) {
                    if (player.id !== this.peer?.id) {
                        this.createRemotePlayer(
                            player.id,
                            player.name || 'Spieler'
                        );

                        if (player.state) {
                            this.updateRemoteState(
                                player.id,
                                player.state
                            );
                        }
                    }
                }

                break;

            case 'player-info':
                this.createRemotePlayer(
                    peerId,
                    data.name || 'Spieler'
                );

                break;

            case 'player-state':
                this.createRemotePlayer(
                    peerId,
                    data.name || 'Spieler'
                );

                this.updateRemoteState(
                    peerId,
                    data.state
                );

                break;

            case 'chat':
                this.onChatMessage({
                    name: data.name,
                    text: String(data.text || '').slice(
                        0,
                        MAX_MESSAGE_LENGTH
                    ),
                    id: peerId
                });

                break;

            case 'world-action':
                this.onWorldAction(data);
                break;

            case 'emote':
                this.playRemoteEmote(peerId, data.emote);
                break;

            case 'leave':
                this.removeRemotePlayer(peerId);
                break;
        }

        // Der Host leitet Nachrichten eines Clients an
        // alle anderen verbundenen Clients weiter.
        if (this.isHost && type !== 'welcome') {
            this.relayMessage(peerId, message);
        }
    }

    relayMessage(senderId, message) {
        for (const [peerId, connection] of this.connections) {
            if (peerId === senderId || !connection.open) continue;

            connection.send(message);
        }
    }

    // --------------------------------------------------
    // Remote-Spieler
    // --------------------------------------------------

    createRemotePlayer(id, name) {
        if (this.remotePlayers.has(id)) return;

        const root = new THREE.Group();

        const bodyMaterial = new THREE.MeshStandardMaterial({
            color: 0x638d61,
            roughness: 1
        });

        const skinMaterial = new THREE.MeshStandardMaterial({
            color: 0xc99572,
            roughness: 1
        });

        const body = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.8, 0.32),
            bodyMaterial
        );

        body.position.y = 1.05;

        const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.42, 0.42),
            skinMaterial
        );

        head.position.y = 1.68;

        const leftArm = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.65, 0.17),
            bodyMaterial
        );

        leftArm.position.set(-0.36, 1.05, 0);

        const rightArm = leftArm.clone();
        rightArm.position.x = 0.36;

        const leftLeg = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.65, 0.2),
            bodyMaterial
        );

        leftLeg.position.set(-0.15, 0.35, 0);

        const rightLeg = leftLeg.clone();
        rightLeg.position.x = 0.15;

        root.add(
            body,
            head,
            leftArm,
            rightArm,
            leftLeg,
            rightLeg
        );

        // Name über dem Kopf
        const label = this.createNameLabel(name);

        label.position.y = 2.2;
        root.add(label);

        this.scene.add(root);

        this.remotePlayers.set(id, {
            id,
            name,
            root,
            head,
            leftArm,
            rightArm,
            leftLeg,
            rightLeg,
            targetState: {
                x: 0,
                y: 0,
                z: 0,
                yaw: 0,
                pitch: 0,
                moving: false
            },
            emote: null,
            animationTime: 0,
            bodyMaterial,
            skinMaterial
        });
    }

    createNameLabel(name) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        canvas.width = 512;
        canvas.height = 128;

        context.fillStyle = 'rgba(20,25,20,0.75)';
        context.roundRect(5, 5, 502, 118, 22);
        context.fill();

        context.font = 'bold 42px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = '#ffffff';

        context.fillText(
            String(name).slice(0, 24),
            256,
            64
        );

        const texture = new THREE.CanvasTexture(canvas);

        const material = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        });

        const sprite = new THREE.Sprite(material);
        sprite.scale.set(1.7, 0.42, 1);

        return sprite;
    }

    updateRemoteState(id, state) {
        if (!state) return;

        const remote = this.remotePlayers.get(id);
        if (!remote) return;

        remote.targetState = {
            x: Number(state.x) || 0,
            y: Number(state.y) || 0,
            z: Number(state.z) || 0,
            yaw: Number(state.yaw) || 0,
            pitch: Number(state.pitch) || 0,
            moving: Boolean(state.moving),
            sprinting: Boolean(state.sprinting),
            tool: state.tool || 'hand'
        };
    }

    removeRemotePlayer(id) {
        const remote = this.remotePlayers.get(id);
        if (!remote) return;

        this.scene.remove(remote.root);

        remote.root.traverse(object => {
            if (object.isSprite) {
                object.material.map?.dispose();
                object.material.dispose();
            }
        });

        remote.bodyMaterial.dispose();
        remote.skinMaterial.dispose();

        this.remotePlayers.delete(id);
    }

    // --------------------------------------------------
    // Animation anderer Spieler
    // --------------------------------------------------

    updateRemotePlayers(delta) {
        for (const remote of this.remotePlayers.values()) {
            const state = remote.targetState;

            const target = new THREE.Vector3(
                state.x,
                state.y,
                state.z
            );

            remote.root.position.lerp(
                target,
                Math.min(1, delta * INTERPOLATION_SPEED)
            );

            remote.root.rotation.y = THREE.MathUtils.damp(
                remote.root.rotation.y,
                state.yaw,
                INTERPOLATION_SPEED,
                delta
            );

            remote.animationTime += delta;

            const movement = state.moving ? 1 : 0;
            const swing = Math.sin(
                remote.animationTime * 9
            ) * 0.45 * movement;

            remote.leftArm.rotation.x = swing;
            remote.rightArm.rotation.x = -swing;

            remote.leftLeg.rotation.x = -swing;
            remote.rightLeg.rotation.x = swing;

            if (remote.emote) {
                remote.animationTime += delta;
            }
        }
    }

    playRemoteEmote(id, emote) {
        const remote = this.remotePlayers.get(id);
        if (!remote) return;

        remote.emote = emote;

        if (emote === 'wave') {
            remote.rightArm.rotation.x = -2;
        }

        if (emote === 'dance') {
            remote.root.rotation.z = 0.2;
        }

        if (emote === 'sit') {
            remote.root.position.y -= 0.3;
        }
    }

    // --------------------------------------------------
    // Eigene Spielerdaten übertragen
    // --------------------------------------------------

    sendPlayerInfo() {
        this.emit('player-info', {
            name: this.playerName
        });
    }

    sendPlayerState() {
        const state = this.localPlayer.getNetworkState?.();

        if (!state) return;

        this.emit('player-state', {
            name: this.playerName,
            state
        });
    }

    sendChat(text) {
        const message = String(text || '')
            .trim()
            .slice(0, MAX_MESSAGE_LENGTH);

        if (!message) return;

        this.emit('chat', {
            name: this.playerName,
            text: message
        });
    }

    sendWorldAction(action) {
        this.emit('world-action', action);
    }

    sendEmote(emote) {
        this.emit('emote', {
            emote
        });
    }

    // --------------------------------------------------
    // Update
    // --------------------------------------------------

    update(delta, elapsed) {
        this.updateRemotePlayers(delta);

        if (elapsed - this.lastUpdate >= UPDATE_INTERVAL / 1000) {
            this.lastUpdate = elapsed;

            if (this.isConnected) {
                this.sendPlayerState();
            }
        }
    }

    // --------------------------------------------------
    // Aufräumen
    // --------------------------------------------------

    disconnect() {
        this.emit('leave');

        for (const id of [...this.remotePlayers.keys()]) {
            this.removeRemotePlayer(id);
        }

        for (const connection of this.connections.values()) {
            connection.close();
        }

        this.connections.clear();

        this.peer?.destroy();
        this.peer = null;

        this.isConnected = false;
        this.isHost = false;
        this.joinCode = null;

        this.onConnectionChange({
            connected: false
        });
    }
}

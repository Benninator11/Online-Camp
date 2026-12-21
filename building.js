
import * as THREE from 'three';

const BUILD_DISTANCE = 7;
const SNAP_DISTANCE = 1.1;

const MATERIALS = {
    wood: new THREE.MeshStandardMaterial({
        color: 0x916039,
        roughness: 0.95
    }),
    stone: new THREE.MeshStandardMaterial({
        color: 0x777b7b,
        roughness: 1
    }),
    fiber: new THREE.MeshStandardMaterial({
        color: 0x9b865d,
        roughness: 1
    })
};

const PREVIEW_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0x79d69a,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
});

const INVALID_MATERIAL = new THREE.MeshStandardMaterial({
    color: 0xe45b52,
    transparent: true,
    opacity: 0.4,
    depthWrite: false
});

const PIECES = {
    plank: {
        name: 'Holzbrett',
        geometry: () => new THREE.BoxGeometry(2, 0.16, 0.35),
        material: 'wood',
        cost: { logs: 1 }
    },
    beam: {
        name: 'Holzbalken',
        geometry: () => new THREE.BoxGeometry(2.5, 0.22, 0.22),
        material: 'wood',
        cost: { logs: 2 }
    },
    wall: {
        name: 'Holzwand',
        geometry: () => new THREE.BoxGeometry(3, 2.4, 0.18),
        material: 'wood',
        cost: { logs: 3 }
    },
    floor: {
        name: 'Holzboden',
        geometry: () => new THREE.BoxGeometry(3, 0.18, 3),
        material: 'wood',
        cost: { logs: 3 }
    },
    pole: {
        name: 'Holzpfosten',
        geometry: () => new THREE.CylinderGeometry(0.13, 0.16, 2.5, 7),
        material: 'wood',
        cost: { logs: 2 }
    },
    stone: {
        name: 'Steinblock',
        geometry: () => new THREE.BoxGeometry(1, 0.8, 1),
        material: 'stone',
        cost: { stones: 4 }
    }
};

export function createBuilding(scene, camera, world, player, inventory = {}, renderer = null) {
    const group = new THREE.Group();
    group.name = 'playerBuildings';
    scene.add(group);

    const raycaster = new THREE.Raycaster();
    raycaster.far = BUILD_DISTANCE;

    const center = new THREE.Vector2(0, 0);

    const pieces = [];
    const ropes = [];

    let selectedPiece = 'plank';
    let preview = null;
    let currentHit = null;

    let rotationY = 0;
    let rotationX = 0;
    let rotationZ = 0;

    let smartSnap = false;
    let placementValid = false;

    const keys = {};

    // --------------------------------------------------
    // Inventar
    // --------------------------------------------------

    function hasResources(cost) {
        return Object.entries(cost).every(([name, amount]) =>
            (inventory[name] ?? 0) >= amount
        );
    }

    function consumeResources(cost) {
        if (!hasResources(cost)) return false;

        for (const [name, amount] of Object.entries(cost)) {
            inventory[name] -= amount;
        }

        return true;
    }

    function refundResources(cost) {
        for (const [name, amount] of Object.entries(cost)) {
            inventory[name] = (inventory[name] ?? 0) + amount;
        }
    }

    // --------------------------------------------------
    // Bauteile
    // --------------------------------------------------

    function createPiece(type, position, rotation = new THREE.Euler()) {
        const definition = PIECES[type];
        if (!definition) return null;

        const mesh = new THREE.Mesh(
            definition.geometry(),
            MATERIALS[definition.material]
        );

        mesh.position.copy(position);
        mesh.rotation.copy(rotation);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        mesh.userData = {
            type,
            name: definition.name,
            cost: { ...definition.cost },
            stable: true
        };

        group.add(mesh);
        pieces.push(mesh);

        return mesh;
    }

    function createPreview(type) {
        if (preview) {
            group.remove(preview);
            preview.geometry?.dispose();
        }

        const definition = PIECES[type];

        preview = new THREE.Mesh(
            definition.geometry(),
            PREVIEW_MATERIAL
        );

        preview.name = 'buildingPreview';
        preview.visible = false;
        preview.renderOrder = 5;

        group.add(preview);
    }

    function selectPiece(type) {
        if (!PIECES[type]) return false;

        selectedPiece = type;
        rotationX = 0;
        rotationY = 0;
        rotationZ = 0;

        createPreview(type);

        return true;
    }

    // --------------------------------------------------
    // Platzierungsposition
    // --------------------------------------------------

    function getRaycastObjects() {
        const objects = [];

        if (world?.terrain) {
            objects.push(world.terrain);
        }

        if (world?.water) {
            objects.push(world.water);
        }

        if (world?.resources) {
            objects.push(...world.resources);
        }

        objects.push(...pieces);

        return objects;
    }

    function getGroundFallback(position) {
        return new THREE.Vector3(
            position.x,
            0,
            position.z
        );
    }

    function calculateHit() {
        raycaster.setFromCamera(center, camera);

        const objects = getRaycastObjects();

        const intersections = raycaster.intersectObjects(
            objects,
            true
        );

        if (intersections.length > 0) {
            const hit = intersections[0];

            if (hit.object === world?.water) {
                return null;
            }

            return {
                point: hit.point.clone(),
                object: hit.object,
                distance: hit.distance,
                normal: hit.face
                    ? hit.face.normal.clone().transformDirection(
                        hit.object.matrixWorld
                    )
                    : new THREE.Vector3(0, 1, 0)
            };
        }

        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);

        const fallback = camera.position.clone().addScaledVector(
            direction,
            4
        );

        return {
            point: getGroundFallback(fallback),
            object: null,
            distance: 4,
            normal: new THREE.Vector3(0, 1, 0)
        };
    }

    // --------------------------------------------------
    // Smart Snapping
    // --------------------------------------------------

    function getSnapPosition(position, type) {
        if (!smartSnap) return position;

        const result = position.clone();

        const candidates = pieces.filter(piece =>
            piece.visible
        );

        let closest = null;
        let closestDistance = SNAP_DISTANCE;

        for (const piece of candidates) {
            const distance = piece.position.distanceTo(result);

            if (distance < closestDistance) {
                closestDistance = distance;
                closest = piece;
            }
        }

        if (closest) {
            const bounds = new THREE.Box3().setFromObject(closest);
            const size = new THREE.Vector3();
            bounds.getSize(size);

            const offset = Math.max(
                size.x,
                size.y,
                size.z
            ) / 2;

            const direction = result.clone()
                .sub(closest.position);

            if (direction.lengthSq() < 0.001) {
                direction.set(0, 1, 0);
            }

            direction.normalize();

            result.copy(closest.position).addScaledVector(
                direction,
                offset + 0.35
            );
        }

        // Grobes Raster für leichteres Bauen.
        const grid = type === 'wall' || type === 'floor'
            ? 0.5
            : 0.25;

        result.x = Math.round(result.x / grid) * grid;
        result.z = Math.round(result.z / grid) * grid;

        return result;
    }

    // --------------------------------------------------
    // Vorschau
    // --------------------------------------------------

    function updatePreview() {
        if (!preview) return;

        currentHit = calculateHit();

        if (!currentHit) {
            preview.visible = false;
            placementValid = false;
            return;
        }

        const position = getSnapPosition(
            currentHit.point,
            selectedPiece
        );

        preview.position.copy(position);

        preview.rotation.set(
            rotationX,
            rotationY,
            rotationZ
        );

        preview.visible = true;

        const definition = PIECES[selectedPiece];

        placementValid =
            hasResources(definition.cost) &&
            currentHit.distance <= BUILD_DISTANCE;

        preview.material = placementValid
            ? PREVIEW_MATERIAL
            : INVALID_MATERIAL;
    }

    // --------------------------------------------------
    // Platzieren und Entfernen
    // --------------------------------------------------

    function placePiece() {
        if (!preview || !placementValid) return null;

        const definition = PIECES[selectedPiece];

        if (!consumeResources(definition.cost)) {
            return null;
        }

        const mesh = createPiece(
            selectedPiece,
            preview.position.clone(),
            preview.rotation.clone()
        );

        if (!mesh) {
            refundResources(definition.cost);
            return null;
        }

        return mesh;
    }

    function removePiece(mesh) {
        const index = pieces.indexOf(mesh);
        if (index === -1) return false;

        refundResources(mesh.userData.cost);

        group.remove(mesh);
        mesh.geometry.dispose();

        pieces.splice(index, 1);

        return true;
    }

    // --------------------------------------------------
    // Seile
    // --------------------------------------------------

    function createRope(start, end) {
        const distance = start.distanceTo(end);

        const segments = Math.max(
            8,
            Math.ceil(distance * 5)
        );

        const points = [];

        for (let i = 0; i <= segments; i++) {
            const t = i / segments;

            const point = new THREE.Vector3().lerpVectors(
                start,
                end,
                t
            );

            point.y -= Math.sin(t * Math.PI) * Math.min(
                0.45,
                distance * 0.08
            );

            points.push(point);
        }

        const geometry = new THREE.BufferGeometry()
            .setFromPoints(points);

        const material = new THREE.LineBasicMaterial({
            color: 0xb69b69
        });

        const rope = new THREE.Line(
            geometry,
            material
        );

        rope.userData = {
            start: start.clone(),
            end: end.clone()
        };

        scene.add(rope);
        ropes.push(rope);

        return rope;
    }

    function attachRope() {
        raycaster.setFromCamera(center, camera);

        const targets = [
            ...pieces,
            ...(world?.resources ?? [])
        ];

        const hits = raycaster.intersectObjects(
            targets,
            true
        );

        if (hits.length === 0) return null;

        const target = hits[0];

        const start = camera.position.clone();
        const end = target.point.clone();

        if (start.distanceTo(end) > BUILD_DISTANCE) {
            return null;
        }

        return createRope(start, end);
    }

    // --------------------------------------------------
    // Eingaben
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
        keys[key] = true;

        if (key === 'g') {
            smartSnap = true;
        }

        if (key === 'f') {
            attachRope();
        }

        if (key === 'r') {
            rotationY += Math.PI / 4;
        }

        if (key === 't') {
            rotationX += Math.PI / 4;
        }

        if (key === 'y') {
            rotationZ += Math.PI / 4;
        }
    }

    function onKeyUp(event) {
        const key = event.key.toLowerCase();
        keys[key] = false;

        if (key === 'g') {
            smartSnap = false;
        }
    }

    function onWheel(event) {
        if (!preview) return;

        const step = Math.PI / 16;

        if (event.shiftKey) {
            rotationX += Math.sign(event.deltaY) * step;
        } else if (event.ctrlKey) {
            rotationZ += Math.sign(event.deltaY) * step;
        } else {
            rotationY += Math.sign(event.deltaY) * step;
        }
    }

    function onMouseDown(event) {
        if (event.button === 0) {
            placePiece();
        }

        if (event.button === 2) {
            raycaster.setFromCamera(center, camera);

            const hits = raycaster.intersectObjects(
                pieces,
                false
            );

            if (hits.length > 0) {
                removePiece(hits[0].object);
            }
        }
    }

    function onContextMenu(event) {
        event.preventDefault();
    }

    function clearBuildKeys() {
        for (const key of Object.keys(keys)) keys[key] = false;
        smartSnap = false;
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearBuildKeys);
    document.addEventListener('wheel', onWheel, {
        passive: true
    });

    const canvas = renderer?.domElement;

    canvas?.addEventListener('mousedown', onMouseDown);
    canvas?.addEventListener('contextmenu', onContextMenu);

    // --------------------------------------------------
    // Update und Speichern
    // --------------------------------------------------

    function update() {
        updatePreview();
    }

    function serialize() {
        return {
            pieces: pieces.map(piece => ({
                type: piece.userData.type,
                position: piece.position.toArray(),
                rotation: [
                    piece.rotation.x,
                    piece.rotation.y,
                    piece.rotation.z
                ]
            })),
            ropes: ropes.map(rope => ({
                start: rope.userData.start.toArray(),
                end: rope.userData.end.toArray()
            }))
        };
    }

    function load(data) {
        if (!data) return;

        for (const piece of [...pieces]) {
            group.remove(piece);
            piece.geometry.dispose();
        }

        pieces.length = 0;

        for (const rope of [...ropes]) {
            scene.remove(rope);
            rope.geometry.dispose();
            rope.material.dispose();
        }

        ropes.length = 0;

        for (const saved of data.pieces ?? []) {
            if (!PIECES[saved.type]) continue;

            const position = new THREE.Vector3(
                ...saved.position
            );

            const rotation = new THREE.Euler(
                ...saved.rotation
            );

            createPiece(
                saved.type,
                position,
                rotation
            );
        }

        for (const saved of data.ropes ?? []) {
            createRope(
                new THREE.Vector3(...saved.start),
                new THREE.Vector3(...saved.end)
            );
        }
    }

    function destroy() {
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', clearBuildKeys);
        document.removeEventListener('wheel', onWheel);

        canvas?.removeEventListener('mousedown', onMouseDown);
        canvas?.removeEventListener('contextmenu', onContextMenu);

        for (const piece of pieces) {
            piece.geometry.dispose();
        }

        for (const rope of ropes) {
            rope.geometry.dispose();
            rope.material.dispose();
            scene.remove(rope);
        }

        if (preview) {
            preview.geometry.dispose();
            group.remove(preview);
        }

        scene.remove(group);
    }

    selectPiece('plank');

    return {
        update,
        selectPiece,
        placePiece,
        removePiece,
        attachRope,
        serialize,
        load,
        get pieces() {
            return pieces;
        },
        get inventory() {
            return inventory;
        },
        destroy
    };
}

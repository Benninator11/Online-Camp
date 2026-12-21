
import * as THREE from 'three';


// ==========================================
// WORLD CONFIGURATION
// ==========================================

const CONFIG = {
    size: 600,

    terrainSegments: 220,

    terrainResolution: 2,

    treeCount: 1900,

    bushCount: 650,

    rockCount: 550,

    grassCount: 19000,

    animalCount: 24,

    birdCount: 16,

    lakeRadius: 29,

    lakeHeight: 5.2,

    maxResourceDistance: 4
};


// ==========================================
// MATERIALS
// ==========================================

const MATERIALS = {

    grass: new THREE.MeshStandardMaterial({
        color: 0x6f9c43,
        roughness: 1
    }),

    grassLight: new THREE.MeshStandardMaterial({
        color: 0x9abf55,
        roughness: 1
    }),

    dirt: new THREE.MeshStandardMaterial({
        color: 0x65513b,
        roughness: 1
    }),

    rock: new THREE.MeshStandardMaterial({
        color: 0x777d78,
        roughness: 1,
        flatShading: true
    }),

    rockDark: new THREE.MeshStandardMaterial({
        color: 0x555d57,
        roughness: 1,
        flatShading: true
    }),

    pineDark: new THREE.MeshStandardMaterial({
        color: 0x28552b,
        roughness: 1,
        flatShading: true
    }),

    pineLight: new THREE.MeshStandardMaterial({
        color: 0x4c8535,
        roughness: 1,
        flatShading: true
    }),

    leaves: new THREE.MeshStandardMaterial({
        color: 0x79a943,
        roughness: 1,
        flatShading: true
    }),

    leavesDark: new THREE.MeshStandardMaterial({
        color: 0x477b32,
        roughness: 1,
        flatShading: true
    }),

    trunk: new THREE.MeshStandardMaterial({
        color: 0x62452e,
        roughness: 1
    }),

    bush: new THREE.MeshStandardMaterial({
        color: 0x416d37,
        roughness: 1,
        flatShading: true
    }),

    moss: new THREE.MeshStandardMaterial({
        color: 0x527b3e,
        roughness: 1
    }),

    water: new THREE.MeshStandardMaterial({
        color: 0x31b7c5,
        roughness: 0.12,
        metalness: 0.12,
        transparent: false,
        opacity: 1
    }),

    deer: new THREE.MeshStandardMaterial({
        color: 0x9a7046,
        roughness: 1,
        flatShading: true
    }),

    rabbit: new THREE.MeshStandardMaterial({
        color: 0xaaa18d,
        roughness: 1,
        flatShading: true
    }),

    bird: new THREE.MeshStandardMaterial({
        color: 0x333b32,
        roughness: 1,
        flatShading: true
    })

};


// ==========================================
// RANDOM HELPERS
// ==========================================

function random(min, max) {

    return min + Math.random() * (max - min);

}

function randomInt(min, max) {

    return Math.floor(random(min, max + 1));

}

function distance2D(x1, z1, x2, z2) {

    return Math.sqrt(
        (x1 - x2) ** 2 +
        (z1 - z2) ** 2
    );

}

function smoothNoise(x, z) {

    const a = Math.sin(x * 0.013 + z * 0.009);

    const b = Math.cos(z * 0.021 - x * 0.014);

    const c = Math.sin(
        x * 0.041 + z * 0.035
    );

    const d = Math.cos(
        x * 0.075 - z * 0.064
    );

    return (
        a * 0.38 +
        b * 0.31 +
        c * 0.19 +
        d * 0.12
    );

}


// ==========================================
// TERRAIN HEIGHT
// ==========================================

export function getTerrainHeight(x, z) {

    const distance = Math.sqrt(
        x * x + z * z
    );

    const largeHills =
        smoothNoise(x, z) * 13;

    const mediumHills =
        Math.sin(x * 0.025) *
        Math.cos(z * 0.031) * 5;

    const smallHills =
        Math.sin(x * 0.09 + z * 0.06) * 1.5;

    const lakeDistance = distance2D(
        x,
        z,
        52,
        -35
    );

    // Lake basin

    const lakeBasin =
        -Math.exp(
            -(lakeDistance * lakeDistance) / 700
        ) * 7;

    // Natural mountain elevation

    const mountain =
        Math.max(0, smoothNoise(x + 150, z - 100)) * 18;

    // Gentle central clearing

    const clearing =
        Math.exp(
            -(distance * distance) / 3000
        ) * -2;

    return (
        8 +
        largeHills +
        mediumHills +
        smallHills +
        lakeBasin +
        mountain +
        clearing
    );

}


// ==========================================
// TERRAIN CREATION
// ==========================================

function createTerrain(scene) {

    const geometry = new THREE.PlaneGeometry(
        CONFIG.size,
        CONFIG.size,
        CONFIG.terrainSegments,
        CONFIG.terrainSegments
    );

    geometry.rotateX(-Math.PI / 2);

    const positions =
        geometry.attributes.position;

    const colors = [];

    const grassColor = new THREE.Color(0x79a943);

    const darkGrass = new THREE.Color(0x4d7835);

    const lightGrass = new THREE.Color(0xb0c85e);

    const rockColor = new THREE.Color(0x8a8980);

    for (let i = 0; i < positions.count; i++) {

        const x = positions.getX(i);

        const z = positions.getZ(i);

        const height = getTerrainHeight(x, z);

        positions.setY(i, height);

        const slopeNoise = smoothNoise(
            x * 1.4,
            z * 1.4
        );

        const color = grassColor.clone();

        color.lerp(
            darkGrass,
            Math.max(0, slopeNoise) * 0.55
        );

        color.lerp(
            lightGrass,
            Math.max(0, -slopeNoise) * 0.22
        );

        if (height > 22) {

            color.lerp(rockColor, 0.45);

        }

        colors.push(
            color.r,
            color.g,
            color.b
        );

    }

    geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(colors, 3)
    );

    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        flatShading: true
    });

    const terrain = new THREE.Mesh(
        geometry,
        material
    );

    terrain.receiveShadow = true;

    terrain.name = 'ForestTerrain';

    scene.add(terrain);

    return terrain;

}


// ==========================================
// LAKE SYSTEM
// ==========================================

function createLake(scene) {

    const group = new THREE.Group();

    const lakeX = 52;

    const lakeZ = -35;

    const geometry = new THREE.CircleGeometry(
        CONFIG.lakeRadius,
        64
    );

    geometry.rotateX(-Math.PI / 2);

    const material = MATERIALS.water.clone();

    const water = new THREE.Mesh(
        geometry,
        material
    );

    water.position.set(
        lakeX,
        CONFIG.lakeHeight,
        lakeZ
    );

    water.receiveShadow = true;

    group.add(water);


    // Shoreline

    const shore = new THREE.Mesh(
        new THREE.RingGeometry(
            CONFIG.lakeRadius - 0.8,
            CONFIG.lakeRadius + 2.4,
            64
        ),

        new THREE.MeshStandardMaterial({
            color: 0x77704e,
            roughness: 1,
            side: THREE.DoubleSide
        })
    );

    shore.rotation.x = -Math.PI / 2;

    shore.position.set(
        lakeX,
        CONFIG.lakeHeight - 0.12,
        lakeZ
    );

    group.add(shore);


    // Water movement

    const originalPositions =
        geometry.attributes.position.array.slice();

    group.userData = {
        water,
        geometry,
        originalPositions,
        time: 0,
        lakeX,
        lakeZ
    };

    scene.add(group);

    return group;

}


function updateLake(lake, delta, elapsed) {

    if (!lake) return;

    const geometry = lake.userData.geometry;

    const positions =
        geometry.attributes.position;

    const original =
        lake.userData.originalPositions;

    for (let i = 0; i < positions.count; i++) {

        const x = original[i * 3];

        const z = original[i * 3 + 2];

        const wave =
            Math.sin(x * 0.25 + elapsed * 1.4) *
            0.045 +
            Math.cos(z * 0.3 + elapsed * 1.1) *
            0.035;

        positions.setY(i, wave);

    }

    positions.needsUpdate = true;

    geometry.computeVertexNormals();

    lake.userData.water.material.opacity =
        0.79 + Math.sin(elapsed * 0.7) * 0.035;

}


// ==========================================
// TREE GEOMETRY
// ==========================================

function createPineTreeGeometry() {

    const group = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.35,
            0.55,
            10,
            7
        ),

        MATERIALS.trunk
    );

    trunk.position.y = 5;

    group.add(trunk);


    const levels = [
        {
            y: 7,
            radius: 5.0,
            height: 8
        },
        {
            y: 12,
            radius: 4.0,
            height: 8
        },
        {
            y: 17,
            radius: 3.0,
            height: 8
        },
        {
            y: 22,
            radius: 2.0,
            height: 7
        }
    ];

    for (let i = 0; i < levels.length; i++) {

        const level = levels[i];

        const foliage = new THREE.Mesh(
            new THREE.ConeGeometry(
                level.radius,
                level.height,
                8,
                1
            ),

            i % 2 === 0
                ? MATERIALS.pineDark
                : MATERIALS.pineLight
        );

        foliage.position.y = level.y;

        group.add(foliage);

    }

    return group;

}


// ==========================================
// DECIDUOUS TREE GEOMETRY
// ==========================================

function createDeciduousTreeGeometry() {

    const group = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.4,
            0.7,
            11,
            7
        ),

        MATERIALS.trunk
    );

    trunk.position.y = 5.5;

    group.add(trunk);


    const crownGeometry =
        new THREE.IcosahedronGeometry(
            5.5,
            1
        );

    const positions =
        crownGeometry.attributes.position;

    for (let i = 0; i < positions.count; i++) {

        const factor = random(0.85, 1.2);

        positions.setXYZ(
            i,
            positions.getX(i) * factor,
            positions.getY(i) * factor,
            positions.getZ(i) * factor
        );

    }

    crownGeometry.computeVertexNormals();

    const crown = new THREE.Mesh(
        crownGeometry,
        MATERIALS.leaves
    );

    crown.position.y = 12;

    group.add(crown);


    const secondCrown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(3.2, 1),
        MATERIALS.leavesDark
    );

    secondCrown.position.set(
        2.8,
        10,
        1.2
    );

    group.add(secondCrown);

    return group;

}


// ==========================================
// INSTANCED TREE FOREST
// ==========================================

function createForest(scene) {
    // Layered, faceted conifers matching the chunky low-poly reference art.
    const tiers = [
        { radius: 5.2, height: 7.8, y: 7.0, material: MATERIALS.pineDark },
        { radius: 4.35, height: 7.2, y: 10.2, material: MATERIALS.pineLight },
        { radius: 3.35, height: 6.5, y: 13.4, material: MATERIALS.leavesDark },
        { radius: 2.35, height: 5.6, y: 16.4, material: MATERIALS.leaves }
    ];
    const pineMeshes = tiers.map(tier => {
        const mesh = new THREE.InstancedMesh(
            new THREE.ConeGeometry(tier.radius, tier.height, 6, 1),
            tier.material,
            CONFIG.treeCount
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
    });
    const trunkGeometry = new THREE.CylinderGeometry(0.25, 0.42, 1, 6);
    const deciduousGeometry = new THREE.IcosahedronGeometry(1, 1);
    const deciduousMesh = new THREE.InstancedMesh(deciduousGeometry, MATERIALS.leaves, CONFIG.treeCount);
    const trunkMesh = new THREE.InstancedMesh(trunkGeometry, MATERIALS.trunk, CONFIG.treeCount);
    const dummy = new THREE.Object3D();
    const trees = [];
    const pineCounts = tiers.map(() => 0);
    let deciduousCount = 0;
    let trunkCount = 0;

    for (let i = 0; i < CONFIG.treeCount; i++) {
        const x = random(-CONFIG.size / 2, CONFIG.size / 2);
        const z = random(-CONFIG.size / 2, CONFIG.size / 2);
        const height = getTerrainHeight(x, z);
        if (distance2D(x, z, 0, 0) < 19) continue;
        if (distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 5) continue;

        const scale = random(0.82, 1.55);
        const isPine = Math.random() < 0.88;
        const rotation = random(0, Math.PI * 2);
        trees.push({ x, z, height, scale, rotation, isPine, alive: true });

        if (isPine) {
            tiers.forEach((tier, index) => {
                dummy.position.set(x, height + tier.y * scale, z);
                dummy.scale.set(scale, scale * random(0.92, 1.08), scale);
                dummy.rotation.y = rotation + index * 0.18;
                dummy.updateMatrix();
                pineMeshes[index].setMatrixAt(pineCounts[index]++, dummy.matrix);
            });
        } else {
            dummy.position.set(x, height + 12 * scale, z);
            dummy.scale.set(5.2 * scale, 5.8 * scale, 5.2 * scale);
            dummy.rotation.y = rotation;
            dummy.updateMatrix();
            deciduousMesh.setMatrixAt(deciduousCount++, dummy.matrix);
        }

        dummy.position.set(x, height + 5.3 * scale, z);
        dummy.scale.set(0.42 * scale, 10.6 * scale, 0.42 * scale);
        dummy.rotation.set(0, rotation, 0);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(trunkCount++, dummy.matrix);
    }

    pineMeshes.forEach((mesh, index) => {
        mesh.count = pineCounts[index];
        mesh.instanceMatrix.needsUpdate = true;
    });
    deciduousMesh.count = deciduousCount;
    trunkMesh.count = trunkCount;
    deciduousMesh.instanceMatrix.needsUpdate = true;
    trunkMesh.instanceMatrix.needsUpdate = true;
    deciduousMesh.castShadow = true;
    trunkMesh.castShadow = true;
    scene.add(deciduousMesh, trunkMesh);

    return { pineMesh: pineMeshes[0], pineMeshes, deciduousMesh, trunkMesh, trees };
}


// ==========================================
// BUSHES
// ==========================================

function createBushes(scene) {

    const geometry =
        new THREE.IcosahedronGeometry(
            1,
            1
        );

    const mesh = new THREE.InstancedMesh(
        geometry,
        MATERIALS.bush,
        CONFIG.bushCount
    );

    const dummy = new THREE.Object3D();

    const bushes = [];

    let count = 0;

    for (let i = 0; i < CONFIG.bushCount; i++) {

        const x = random(-270, 270);

        const z = random(-270, 270);

        if (
            distance2D(x, z, 0, 0) < 8 ||
            distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 6
        ) {

            continue;

        }

        const scale = random(0.6, 1.8);

        dummy.position.set(
            x,
            getTerrainHeight(x, z) + scale * 0.4,
            z
        );

        dummy.scale.set(
            scale * 1.3,
            scale,
            scale
        );

        dummy.rotation.y = random(0, Math.PI * 2);

        dummy.updateMatrix();

        mesh.setMatrixAt(count++, dummy.matrix);

        bushes.push({
            x,
            z,
            collected: false,
            resource: 'plant_fiber'
        });

    }

    mesh.count = count;

    mesh.instanceMatrix.needsUpdate = true;

    mesh.castShadow = true;

    scene.add(mesh);

    return {
        mesh,
        bushes
    };

}


// ==========================================
// ROCKS
// ==========================================

function createRocks(scene) {

    const geometry =
        new THREE.DodecahedronGeometry(
            1,
            1
        );

    const mesh = new THREE.InstancedMesh(
        geometry,
        MATERIALS.rock,
        CONFIG.rockCount
    );

    const dummy = new THREE.Object3D();

    const rocks = [];

    let count = 0;

    for (let i = 0; i < CONFIG.rockCount; i++) {

        const x = random(-280, 280);

        const z = random(-280, 280);

        if (
            distance2D(x, z, 0, 0) < 10 ||
            distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 3
        ) {

            continue;

        }

        const scale = random(0.5, 2.7);

        dummy.position.set(
            x,
            getTerrainHeight(x, z) + scale * 0.4,
            z
        );

        dummy.scale.set(
            scale * random(0.8, 1.3),
            scale * random(0.6, 1.2),
            scale
        );

        dummy.rotation.set(
            random(0, 0.5),
            random(0, Math.PI * 2),
            random(0, 0.5)
        );

        dummy.updateMatrix();

        mesh.setMatrixAt(
            count++,
            dummy.matrix
        );

        rocks.push({
            x,
            z,
            collected: false,
            resource: 'stone'
        });

    }

    mesh.count = count;

    mesh.instanceMatrix.needsUpdate = true;

    mesh.castShadow = true;

    mesh.receiveShadow = true;

    scene.add(mesh);

    return {
        mesh,
        rocks
    };

}


// ==========================================
// GRASS
// ==========================================

function createGrass(scene) {

    const geometry = new THREE.BufferGeometry();

    const positions = [];

    const colors = [];

    const indices = [];

    const color1 = new THREE.Color(0x718e48);

    const color2 = new THREE.Color(0x9aaa5c);

    const bladeCount = CONFIG.grassCount;

    for (let i = 0; i < bladeCount; i++) {

        const x = random(-280, 280);

        const z = random(-280, 280);

        if (
            distance2D(x, z, 0, 0) < 10
        ) {

            continue;

        }

        if (
            distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 3
        ) {

            continue;

        }

        const y = getTerrainHeight(x, z);

        const height = random(0.3, 0.9);

        const width = random(0.06, 0.14);

        const base = positions.length / 3;

        const leanX = random(-0.2, 0.2);

        const leanZ = random(-0.2, 0.2);

        positions.push(
            x - width, y, z,
            x + width, y, z,
            x + leanX, y + height, z + leanZ
        );

        const color = color1.clone().lerp(
            color2,
            Math.random()
        );

        for (let j = 0; j < 3; j++) {

            colors.push(
                color.r,
                color.g,
                color.b
            );

        }

        indices.push(
            base,
            base + 1,
            base + 2
        );

    }

    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
            positions,
            3
        )
    );

    geometry.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(
            colors,
            3
        )
    );

    geometry.setIndex(indices);

    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 1
    });

    const grass = new THREE.Mesh(
        geometry,
        material
    );

    grass.receiveShadow = true;

    scene.add(grass);

    return grass;

}


// ==========================================
// ANIMAL MODEL CREATION
// ==========================================

function createDeerModel() {

    const group = new THREE.Group();

    const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.75, 0.6),
        MATERIALS.deer
    );

    body.position.y = 1.25;

    group.add(body);


    const neck = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.9, 0.35),
        MATERIALS.deer
    );

    neck.position.set(
        0.38,
        1.75,
        0
    );

    neck.rotation.z = -0.3;

    group.add(neck);


    const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.38, 0.42),
        MATERIALS.deer
    );

    head.position.set(
        0.65,
        2.1,
        0
    );

    group.add(head);


    const eyeGeometry =
        new THREE.SphereGeometry(0.055, 8, 8);

    const eyeMaterial =
        new THREE.MeshBasicMaterial({
            color: 0x111111
        });

    for (const side of [-1, 1]) {

        const eye = new THREE.Mesh(
            eyeGeometry,
            eyeMaterial
        );

        eye.position.set(
            0.84,
            2.18,
            side * 0.19
        );

        group.add(eye);

    }


    const legs = [];

    for (let x of [-0.38, 0.38]) {

        for (let z of [-0.2, 0.2]) {

            const leg = new THREE.Mesh(
                new THREE.BoxGeometry(
                    0.16,
                    0.8,
                    0.16
                ),

                MATERIALS.deer
            );

            leg.position.set(
                x,
                0.65,
                z
            );

            group.add(leg);

            legs.push(leg);

        }

    }

    group.userData.legs = legs;

    return group;

}


// ==========================================
// RABBIT MODEL
// ==========================================

function createRabbitModel() {

    const group = new THREE.Group();

    const body = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 1),
        MATERIALS.rabbit
    );

    body.position.y = 0.45;

    group.add(body);


    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        MATERIALS.rabbit
    );

    head.position.set(
        0.25,
        0.72,
        0
    );

    group.add(head);


    for (let side of [-1, 1]) {

        const ear = new THREE.Mesh(
            new THREE.BoxGeometry(
                0.12,
                0.65,
                0.12
            ),

            MATERIALS.rabbit
        );

        ear.position.set(
            0.24,
            1.12,
            side * 0.13
        );

        ear.rotation.z = -0.15;

        group.add(ear);

    }

    return group;

}


// ==========================================
// ANIMAL SYSTEM
// ==========================================

function createAnimals(scene) {

    const animals = [];

    for (
        let i = 0;
        i < CONFIG.animalCount;
        i++
    ) {

        const isDeer = i % 3 !== 0;

        const model = isDeer
            ? createDeerModel()
            : createRabbitModel();

        const x = random(-230, 230);

        const z = random(-230, 230);

        model.position.set(
            x,
            getTerrainHeight(x, z),
            z
        );

        const scale = isDeer
            ? random(0.8, 1.15)
            : random(0.8, 1.2);

        model.scale.setScalar(scale);

        scene.add(model);

        animals.push({
            model,
            type: isDeer ? 'deer' : 'rabbit',

            x,
            z,

            targetX: x,
            targetZ: z,

            direction: random(0, Math.PI * 2),

            speed: random(0.4, 1.5),

            timer: random(2, 8),

            animationTime: random(0, 10)
        });

    }

    return animals;

}


// ==========================================
// BIRD SYSTEM
// ==========================================

function createBirds(scene) {

    const birds = [];

    const birdGeometry =
        new THREE.ConeGeometry(
            0.22,
            0.65,
            4
        );

    const birdMaterial = MATERIALS.bird;

    for (
        let i = 0;
        i < CONFIG.birdCount;
        i++
    ) {

        const bird = new THREE.Group();

        const body = new THREE.Mesh(
            birdGeometry,
            birdMaterial
        );

        body.rotation.z = -Math.PI / 2;

        bird.add(body);


        const leftWing = new THREE.Mesh(
            new THREE.BoxGeometry(
                0.8,
                0.04,
                0.28
            ),
            birdMaterial
        );

        leftWing.position.set(
            0,
            0,
            -0.3
        );

        bird.add(leftWing);


        const rightWing = new THREE.Mesh(
            new THREE.BoxGeometry(
                0.8,
                0.04,
                0.28
            ),
            birdMaterial
        );

        rightWing.position.set(
            0,
            0,
            0.3
        );

        bird.add(rightWing);

        bird.position.set(
            random(-100, 100),
            random(15, 35),
            random(-100, 100)
        );

        scene.add(bird);

        birds.push({
            model: bird,
            leftWing,
            rightWing,
            speed: random(3, 7),
            angle: random(0, Math.PI * 2),
            animation: random(0, 10)
        });

    }

    return birds;

}


// ==========================================
// ANIMAL UPDATE
// ==========================================

function updateAnimals(animals, delta, elapsed) {

    for (const animal of animals) {

        animal.timer -= delta;

        animal.animationTime += delta;

        if (animal.timer <= 0) {

            animal.targetX =
                animal.x + random(-15, 15);

            animal.targetZ =
                animal.z + random(-15, 15);

            animal.timer = random(3, 9);

            if (Math.random() < 0.2) {

                animal.targetX = animal.x;

                animal.targetZ = animal.z;

            }

        }

        const dx = animal.targetX - animal.x;

        const dz = animal.targetZ - animal.z;

        const distance = Math.sqrt(
            dx * dx + dz * dz
        );

        if (distance > 0.3) {

            const movement = Math.min(
                distance,
                animal.speed * delta
            );

            animal.x +=
                dx / distance * movement;

            animal.z +=
                dz / distance * movement;

            animal.direction = Math.atan2(
                dx,
                dz
            );

        }

        animal.model.position.x = animal.x;

        animal.model.position.z = animal.z;

        animal.model.position.y =
            getTerrainHeight(animal.x, animal.z);

        animal.model.rotation.y =
            animal.direction;

        const moving = distance > 0.3;

        if (animal.type === 'deer') {

            animal.model.position.y +=
                Math.sin(animal.animationTime * 5) *
                (moving ? 0.045 : 0.012);

            for (
                let i = 0;
                i < animal.model.userData.legs.length;
                i++
            ) {

                const leg =
                    animal.model.userData.legs[i];

                leg.rotation.z = moving
                    ? Math.sin(
                        animal.animationTime * 7 +
                        i * Math.PI
                    ) * 0.35
                    : 0;

            }

        } else {

            animal.model.position.y +=
                Math.sin(animal.animationTime * 4) *
                (moving ? 0.08 : 0.015);

        }

    }

}


// ==========================================
// BIRD UPDATE
// ==========================================

function updateBirds(birds, delta, elapsed) {

    for (const bird of birds) {

        bird.angle += delta * 0.12;

        bird.animation += delta * 13;

        bird.model.position.x +=
            Math.sin(bird.angle) *
            bird.speed *
            delta;

        bird.model.position.z +=
            Math.cos(bird.angle) *
            bird.speed *
            delta;

        bird.model.position.y +=
            Math.sin(elapsed * 1.8) *
            delta * 0.8;

        const flap = Math.sin(
            bird.animation
        ) * 0.65;

        bird.leftWing.rotation.z = flap;

        bird.rightWing.rotation.z = -flap;

        bird.model.rotation.y =
            bird.angle + Math.PI;

    }

}


// ==========================================
// RESOURCE SYSTEM
// ==========================================

function createResource(
    scene,
    type,
    x,
    z
) {

    const group = new THREE.Group();

    let geometry;

    let material;

    switch (type) {

        case 'stick':

            geometry = new THREE.CylinderGeometry(
                0.06,
                0.09,
                1.5,
                5
            );

            material = MATERIALS.trunk;

            break;

        case 'branch':

            geometry = new THREE.CylinderGeometry(
                0.08,
                0.14,
                2.2,
                5
            );

            material = MATERIALS.trunk;

            break;

        case 'moss':

            geometry = new THREE.IcosahedronGeometry(
                0.5,
                1
            );

            material = MATERIALS.moss;

            break;

        case 'leaves':

            geometry = new THREE.PlaneGeometry(
                0.6,
                0.6
            );

            material = MATERIALS.leaves;

            break;

        case 'fiber':

            geometry = new THREE.IcosahedronGeometry(
                0.25,
                0
            );

            material = MATERIALS.grassLight;

            break;

        case 'log':

            geometry = new THREE.CylinderGeometry(
                0.32,
                0.38,
                2.8,
                7
            );

            material = MATERIALS.trunk;

            break;

        default:

            geometry = new THREE.DodecahedronGeometry(
                0.4,
                0
            );

            material = MATERIALS.rock;

    }

    const mesh = new THREE.Mesh(
        geometry,
        material
    );

    mesh.rotation.set(
        random(-0.3, 0.3),
        random(0, Math.PI),
        random(-0.3, 0.3)
    );

    mesh.castShadow = true;

    group.add(mesh);

    group.position.set(
        x,
        getTerrainHeight(x, z) + 0.45,
        z
    );

    scene.add(group);

    return {
        type,
        mesh: group,
        x,
        z,
        collected: false,
        baseY: group.position.y,
        animationOffset: random(0, 10)
    };

}


// ==========================================
// RESOURCE SPAWNS
// ==========================================

function createResources(scene) {

    const resources = [];

    const resourceTypes = [
        'stick',
        'branch',
        'moss',
        'leaves',
        'fiber',
        'log',
        'stone'
    ];

    for (let i = 0; i < 180; i++) {

        const x = random(-260, 260);

        const z = random(-260, 260);

        if (
            distance2D(x, z, 0, 0) < 12 ||
            distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 4
        ) {

            continue;

        }

        const type =
            resourceTypes[
                randomInt(0, resourceTypes.length - 1)
            ];

        resources.push(
            createResource(
                scene,
                type,
                x,
                z
            )
        );

    }

    // A small ring of visible, loose starter materials makes the first
    // gathering actions reachable without giving the player any items.
    const starterTypes = [
        'stick', 'branch', 'leaves', 'moss', 'fiber', 'log', 'stone',
        'stick', 'branch', 'leaves', 'moss', 'fiber', 'log', 'stone',
        'stick', 'branch', 'leaves', 'moss', 'fiber', 'log', 'stone'
    ];

    for (let i = 0; i < starterTypes.length; i++) {
        const angle = (i / starterTypes.length) * Math.PI * 2;
        const radius = 22 + (i % 3) * 2.5;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        if (distance2D(x, z, 52, -35) < CONFIG.lakeRadius + 5) continue;

        resources.push(createResource(scene, starterTypes[i], x, z));
    }

    return resources;

}


// ==========================================
// RESOURCE UPDATE
// ==========================================

function updateResources(resources, elapsed) {

    for (const resource of resources) {

        if (resource.collected) continue;

        resource.mesh.position.y =
            resource.baseY +
            Math.sin(
                elapsed * 1.5 +
                resource.animationOffset
            ) * 0.07;

    }

}


// ==========================================
// RESOURCE COLLECTION
// ==========================================

export function collectResource(
    world,
    playerPosition,
    maximumDistance = CONFIG.maxResourceDistance
) {

    if (!world || !playerPosition) return null;

    let nearest = null;

    let nearestDistance = maximumDistance;

    for (const resource of world.resources) {

        if (resource.collected) continue;

        const distance = distance2D(
            playerPosition.x,
            playerPosition.z,
            resource.x,
            resource.z
        );

        if (distance < nearestDistance) {

            nearestDistance = distance;

            nearest = resource;

        }

    }

    if (!nearest) return null;

    nearest.collected = true;

    nearest.mesh.visible = false;

    return {
        type: nearest.type,
        amount: 1
    };

}


// ==========================================
// TREE LOOKUP
// ==========================================

export function findNearestTree(
    world,
    position,
    maximumDistance = 5
) {

    if (!world || !position) return null;

    let nearest = null;

    let nearestDistance = maximumDistance;

    for (const tree of world.forest.trees) {

        if (!tree.alive) continue;

        const distance = distance2D(
            position.x,
            position.z,
            tree.x,
            tree.z
        );

        if (distance < nearestDistance) {

            nearest = tree;

            nearestDistance = distance;

        }

    }

    return nearest;

}


// ==========================================
// TREE FALLING
// ==========================================

export function fellTree(
    world,
    tree
) {

    if (!world || !tree || !tree.alive) {

        return null;

    }

    tree.alive = false;

    const log = createResource(
        world.scene,
        'log',
        tree.x,
        tree.z
    );

    const branch = createResource(
        world.scene,
        'branch',
        tree.x + random(-2, 2),
        tree.z + random(-2, 2)
    );

    world.resources.push(log, branch);

    return {
        logs: 2,
        branches: 1
    };

}


// ==========================================
// WORLD CREATION
// ==========================================


function createMountainRange(scene) {
    const group = new THREE.Group();
    const rockMaterials = [
        new THREE.MeshStandardMaterial({ color: 0x777d83, roughness: 1, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x92999b, roughness: 1, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x59666e, roughness: 1, flatShading: true })
    ];
    const snowMaterials = [
        new THREE.MeshStandardMaterial({ color: 0xf0f1e8, roughness: 1, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0xcbd8d9, roughness: 1, flatShading: true })
    ];
    const peaks = 22;
    for (let i = 0; i < peaks; i++) {
        const angle = (i / peaks) * Math.PI * 2 + random(-0.09, 0.09);
        const distance = random(330, 390);
        const height = random(48, 105);
        const radius = random(28, 54);
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        const mountain = new THREE.Mesh(
            new THREE.ConeGeometry(radius, height, randomInt(5, 7), 2),
            rockMaterials[randomInt(0, rockMaterials.length - 1)]
        );
        mountain.position.set(x, height * 0.38 - 3, z);
        mountain.rotation.y = random(0, Math.PI);
        mountain.scale.set(random(1.0, 1.55), 1, random(0.8, 1.2));
        mountain.castShadow = true;
        mountain.receiveShadow = true;
        group.add(mountain);

        // Broken snow caps create the angular alpine silhouette in the references.
        if (height > 66) {
            const capHeight = height * random(0.22, 0.34);
            const cap = new THREE.Mesh(
                new THREE.ConeGeometry(radius * 0.42, capHeight, 5, 1),
                snowMaterials[randomInt(0, snowMaterials.length - 1)]
            );
            cap.position.set(x, height * 0.38 + height * 0.38, z);
            cap.rotation.y = mountain.rotation.y + random(-0.3, 0.3);
            cap.scale.set(1.05, 1, 1.05);
            cap.castShadow = true;
            group.add(cap);
        }
    }
    scene.add(group);
    return group;
}

export function createWorld(scene) {

    const world = {
        scene,

        terrain: null,

        mountains: null,

        lake: null,

        forest: null,

        bushes: null,

        rocks: null,

        grass: null,

        animals: [],

        birds: [],

        resources: [],

        elapsed: 0
    };


    // TERRAIN

    world.terrain = createTerrain(scene);

    // Distant faceted alpine peaks frame the forest horizon.
    world.mountains = createMountainRange(scene);


    // LAKE

    world.lake = createLake(scene);


    // FOREST

    world.forest = createForest(scene);


    // BUSHES

    world.bushes = createBushes(scene);


    // ROCKS

    world.rocks = createRocks(scene);


    // GRASS

    world.grass = createGrass(scene);


    // ANIMALS

    world.animals = createAnimals(scene);


    // BIRDS

    world.birds = createBirds(scene);


    // RESOURCES

    world.resources = createResources(scene);


    // STARTING POSITION

    world.spawnPoint = new THREE.Vector3(
        0,
        getTerrainHeight(0, 0) + 2,
        0
    );


    console.log(
        'Forest world created:',
        world
    );

    return world;

}


// ==========================================
// WORLD UPDATE
// ==========================================

export function updateWorld(
    world,
    delta,
    elapsed
) {

    if (!world) return;

    world.elapsed = elapsed;

    updateLake(
        world.lake,
        delta,
        elapsed
    );

    updateAnimals(
        world.animals,
        delta,
        elapsed
    );

    updateBirds(
        world.birds,
        delta,
        elapsed
    );

    updateResources(
        world.resources,
        elapsed
    );

}

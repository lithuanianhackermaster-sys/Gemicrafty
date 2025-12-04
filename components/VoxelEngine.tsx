
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls';
import { BlockType, BLOCK_KEYS } from '../types';
import { createTextureAtlas, getUVsForBlock } from '../utils/textures';
import { playSound } from '../utils/audio';

interface VoxelEngineProps {
  onLockChange: (isLocked: boolean) => void;
  selectedBlock: BlockType;
  onHoverBlockChange: (block: BlockType | null) => void;
  setControlsRef: (controls: PointerLockControls | null) => void;
  onBlockMine: (type: BlockType) => void;
  onBlockPlace: (type: BlockType) => boolean;
  onPlayerHealthChange: (hp: number) => void;
}

const WORLD_SIZE = 64; 
const SEA_LEVEL = 6;
// Player Physics Constants
const PLAYER_HEIGHT = 1.75;
const PLAYER_RADIUS = 0.3;
const GRAVITY = 36.0; 
const JUMP_FORCE = 10.0;
const MOVE_SPEED = 6.0;
const REACH_DISTANCE = 6.0;

enum MobType { SLIME, ZOMBIE, PIG }

export const VoxelEngine: React.FC<VoxelEngineProps> = ({ 
  onLockChange, 
  selectedBlock, 
  onHoverBlockChange,
  setControlsRef,
  onBlockMine,
  onBlockPlace,
  onPlayerHealthChange
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const selectedBlockRef = useRef(selectedBlock); 
  const playerHealthRef = useRef(20);
  const lastDamageTimeRef = useRef(0);
  
  useEffect(() => {
    selectedBlockRef.current = selectedBlock;
  }, [selectedBlock]);

  useEffect(() => {
    if (!mountRef.current) return;

    // --- SETUP ---
    const scene = new THREE.Scene();
    // Sky color adjusted for ACES Filmic
    const SKY_COLOR = 0x87CEEB;
    scene.background = new THREE.Color(SKY_COLOR);
    // Exponential fog looks much more realistic ("shader" feel)
    scene.fog = new THREE.FogExp2(SKY_COLOR, 0.015);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(WORLD_SIZE / 2, 40, WORLD_SIZE / 2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio); 
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Tone Mapping makes lighting look "Next Gen" / "Shader-like"
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    mountRef.current.appendChild(renderer.domElement);

    // --- LIGHTING & ATMOSPHERE ---
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6); // Soft ambient
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
    scene.add(hemiLight);

    // Sun Logic
    const sunGroup = new THREE.Group();
    scene.add(sunGroup);

    // Sun Mesh (Visual)
    const sunGeo = new THREE.SphereGeometry(8, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffdd44 });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(50, 80, -20);
    sunGroup.add(sunMesh);

    // Sun Light (Shadows)
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.copy(sunMesh.position);
    dirLight.castShadow = true;
    // High-Res Shadows
    dirLight.shadow.mapSize.width = 4096;
    dirLight.shadow.mapSize.height = 4096;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.02;
    const shadowSize = WORLD_SIZE * 1.5;
    dirLight.shadow.camera.left = -shadowSize;
    dirLight.shadow.camera.right = shadowSize;
    dirLight.shadow.camera.top = shadowSize;
    dirLight.shadow.camera.bottom = -shadowSize;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 200;
    sunGroup.add(dirLight);

    // --- CLOUDS ---
    // Procedural Voxel Clouds using InstancedMesh
    const CLOUD_COUNT = 800;
    const cloudGeo = new THREE.BoxGeometry(4, 2, 4);
    const cloudMat = new THREE.MeshStandardMaterial({ 
        color: 0xffffff, 
        transparent: true, 
        opacity: 0.8,
        flatShading: true
    });
    const cloudsMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
    cloudsMesh.castShadow = true; // Clouds cast shadows on the ground!
    cloudsMesh.receiveShadow = false;
    scene.add(cloudsMesh);

    const cloudData: { velocity: number, x: number, z: number, y: number }[] = [];
    const dummyCloud = new THREE.Object3D();
    
    for(let i=0; i<CLOUD_COUNT; i++) {
        const x = (Math.random() * WORLD_SIZE * 3) - WORLD_SIZE;
        const z = (Math.random() * WORLD_SIZE * 3) - WORLD_SIZE;
        const y = 60 + Math.random() * 10;
        cloudData.push({ velocity: 0.5 + Math.random() * 0.5, x, y, z });
        
        dummyCloud.position.set(x, y, z);
        dummyCloud.updateMatrix();
        cloudsMesh.setMatrixAt(i, dummyCloud.matrix);
    }
    cloudsMesh.instanceMatrix.needsUpdate = true;

    // --- CONTROLS ---
    const controls = new PointerLockControls(camera, document.body);
    setControlsRef(controls);

    const handleLockChange = () => {
      onLockChange(controls.isLocked);
    };

    controls.addEventListener('lock', handleLockChange);
    controls.addEventListener('unlock', handleLockChange);

    // --- WORLD DATA ---
    const worldData = new Map<string, BlockType>();
    const getKey = (x: number, y: number, z: number) => `${x},${y},${z}`;
    
    // --- GENERATION ---
    const simpleNoise = (x: number, z: number) => {
       return Math.sin(x * 0.05) * Math.cos(z * 0.05) * 4 + Math.sin(x * 0.1 + z * 0.1) * 2;
    };

    for (let x = 0; x < WORLD_SIZE; x++) {
      for (let z = 0; z < WORLD_SIZE; z++) {
        worldData.set(getKey(x, 0, z), BlockType.BEDROCK);

        const h = Math.floor(10 + simpleNoise(x, z));
        
        for (let y = 1; y <= h; y++) {
          let type = BlockType.DIRT;
          if (y === h) type = (y <= SEA_LEVEL + 1) ? BlockType.SAND : BlockType.GRASS;
          if (y < h - 3) type = BlockType.STONE;
          
          worldData.set(getKey(x, y, z), type);
        }

        for (let y = h + 1; y <= SEA_LEVEL; y++) {
            worldData.set(getKey(x, y, z), BlockType.WATER);
        }
        
        if (x > 2 && x < WORLD_SIZE-2 && z > 2 && z < WORLD_SIZE-2 && h > SEA_LEVEL) {
            if (Math.random() < 0.015) {
                const treeH = h;
                for(let ty=1; ty<=4; ty++) worldData.set(getKey(x, treeH+ty, z), BlockType.WOOD);
                for(let lx=x-2; lx<=x+2; lx++) {
                    for(let lz=z-2; lz<=z+2; lz++) {
                        for(let ly=treeH+3; ly<=treeH+5; ly++) {
                            if (!worldData.has(getKey(lx, ly, lz))) {
                                worldData.set(getKey(lx, ly, lz), BlockType.LEAVES);
                            }
                        }
                    }
                }
            }
        }
      }
    }

    // --- MOBS ---
    interface Mob {
        type: MobType;
        mesh: THREE.Group;
        velocity: THREE.Vector3;
        active: boolean;
        hp: number;
        maxHp: number;
        lastHitTime: number;
        animParts: {
            leftArm?: THREE.Object3D;
            rightArm?: THREE.Object3D;
            leftLeg?: THREE.Object3D;
            rightLeg?: THREE.Object3D;
            head?: THREE.Object3D;
            [key: string]: THREE.Object3D | undefined;
        };
    }
    const mobs: Mob[] = [];

    const createMob = (type: MobType, x: number, z: number, y: number) => {
        const group = new THREE.Group();
        group.position.set(x, y, z);
        const animParts: any = {};

        if (type === MobType.SLIME) {
            // Translucent Outer Shell
            const shellGeo = new THREE.BoxGeometry(1, 1, 1);
            const shellMat = new THREE.MeshStandardMaterial({ 
                color: 0x44ff44, 
                transparent: true, 
                opacity: 0.6,
                roughness: 0.2
            });
            const shell = new THREE.Mesh(shellGeo, shellMat);
            group.add(shell);

            // Inner Core
            const coreGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
            const coreMat = new THREE.MeshStandardMaterial({ color: 0x228822 });
            const core = new THREE.Mesh(coreGeo, coreMat);
            group.add(core);

            // Eyes
            const eyeGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
            const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
            const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
            leftEye.position.set(-0.2, 0.1, 0.4);
            const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
            rightEye.position.set(0.2, 0.1, 0.4);
            core.add(leftEye);
            core.add(rightEye);

            group.scale.set(0.7, 0.7, 0.7);

        } else if (type === MobType.PIG) {
            // Body
            const bodyGeo = new THREE.BoxGeometry(0.8, 0.6, 1.2);
            const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffaaaa });
            const body = new THREE.Mesh(bodyGeo, bodyMat);
            body.position.y = 0.5;
            group.add(body);

            // Head
            const headGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
            const head = new THREE.Mesh(headGeo, bodyMat);
            head.position.set(0, 0.5, 0.7); 
            head.position.y = 0.8;
            head.position.z = 0.8;
            group.add(head);
            animParts.head = head;

            // Snout
            const snoutGeo = new THREE.BoxGeometry(0.2, 0.15, 0.1);
            const snout = new THREE.Mesh(snoutGeo, new THREE.MeshStandardMaterial({ color: 0xd98c8c }));
            snout.position.set(0, -0.1, 0.35);
            head.add(snout);

            // Eyes
            const eyeGeo = new THREE.BoxGeometry(0.1, 0.1, 0.05);
            const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
            const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
            leftEye.position.set(-0.2, 0.1, 0.31);
            head.add(leftEye);
            const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
            rightEye.position.set(0.2, 0.1, 0.31);
            head.add(rightEye);

            // Legs function
            const createLeg = (px: number, pz: number) => {
                const legGeo = new THREE.BoxGeometry(0.2, 0.4, 0.2);
                const leg = new THREE.Mesh(legGeo, bodyMat);
                leg.position.set(px, 0.2, pz);
                return leg;
            };

            const fl = createLeg(-0.25, 0.4);
            const fr = createLeg(0.25, 0.4);
            const bl = createLeg(-0.25, -0.4);
            const br = createLeg(0.25, -0.4);
            
            group.add(fl, fr, bl, br);
            animParts.leftLeg = fl;
            animParts.rightLeg = fr;
            animParts.backLeft = bl;
            animParts.backRight = br;

        } else if (type === MobType.ZOMBIE) {
            // Colors
            const skinMat = new THREE.MeshStandardMaterial({ color: 0x477839 }); // Green
            const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2244aa }); // Blue
            const pantsMat = new THREE.MeshStandardMaterial({ color: 0x442266 }); // Purple

            // Body
            const bodyGeo = new THREE.BoxGeometry(0.5, 0.75, 0.25);
            const body = new THREE.Mesh(bodyGeo, shirtMat);
            body.position.y = 1.1;
            group.add(body);

            // Head
            const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
            const head = new THREE.Mesh(headGeo, skinMat);
            head.position.y = 1.75;
            group.add(head);

            // Eyes
            const eyeGeo = new THREE.BoxGeometry(0.1, 0.08, 0.05);
            const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
            const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
            leftEye.position.set(-0.12, 0.0, 0.26);
            head.add(leftEye);
            const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
            rightEye.position.set(0.12, 0.0, 0.26);
            head.add(rightEye);

            // Arms
            const armGeo = new THREE.BoxGeometry(0.2, 0.75, 0.2);
            
            const leftArmGroup = new THREE.Group();
            leftArmGroup.position.set(-0.35, 1.4, 0);
            const leftArm = new THREE.Mesh(armGeo, skinMat);
            leftArm.position.y = -0.3; 
            leftArmGroup.add(leftArm);
            group.add(leftArmGroup);
            
            const rightArmGroup = new THREE.Group();
            rightArmGroup.position.set(0.35, 1.4, 0);
            const rightArm = new THREE.Mesh(armGeo, skinMat);
            rightArm.position.y = -0.3;
            rightArmGroup.add(rightArm);
            group.add(rightArmGroup);

            // Raised zombie arms
            leftArmGroup.rotation.x = -Math.PI / 2;
            rightArmGroup.rotation.x = -Math.PI / 2;

            animParts.leftArm = leftArmGroup;
            animParts.rightArm = rightArmGroup;

            // Legs
            const legGeo = new THREE.BoxGeometry(0.2, 0.75, 0.2);
            
            const leftLegGroup = new THREE.Group();
            leftLegGroup.position.set(-0.12, 0.75, 0);
            const leftLeg = new THREE.Mesh(legGeo, pantsMat);
            leftLeg.position.y = -0.375;
            leftLegGroup.add(leftLeg);
            group.add(leftLegGroup);

            const rightLegGroup = new THREE.Group();
            rightLegGroup.position.set(0.12, 0.75, 0);
            const rightLeg = new THREE.Mesh(legGeo, pantsMat);
            rightLeg.position.y = -0.375;
            rightLegGroup.add(rightLeg);
            group.add(rightLegGroup);

            animParts.leftLeg = leftLegGroup;
            animParts.rightLeg = rightLegGroup;
        }
        
        group.traverse(obj => { if(obj instanceof THREE.Mesh) obj.castShadow = true; });
        scene.add(group);
        mobs.push({ 
            type, 
            mesh: group, 
            velocity: new THREE.Vector3(), 
            active: true, 
            animParts,
            hp: 5, // MOBS NOW HAVE 5 HP
            maxHp: 5,
            lastHitTime: 0
        });
    };

    // Spawn initial mobs
    for(let i=0; i<15; i++) {
        const mx = Math.floor(Math.random() * (WORLD_SIZE - 2) + 1);
        const mz = Math.floor(Math.random() * (WORLD_SIZE - 2) + 1);
        let my = 20;
        for(let y=30; y>0; y--) {
            if(worldData.has(getKey(mx, y, mz))) {
                if (worldData.get(getKey(mx, y, mz)) !== BlockType.WATER) {
                     my = y + 2;
                     break;
                }
            }
        }
        const mobType = i < 5 ? MobType.SLIME : (i < 10 ? MobType.PIG : MobType.ZOMBIE);
        createMob(mobType, mx, mz, my);
    }

    // --- MESHING ---
    const { material } = createTextureAtlas();
    const standardMaterial = new THREE.MeshStandardMaterial({
        map: material.map,
        transparent: material.transparent,
        alphaTest: 0.1,
        roughness: 0.9,
        metalness: 0.05,
        side: THREE.DoubleSide
    });

    const meshes: Record<BlockType, THREE.InstancedMesh> = {} as any;
    const dummy = new THREE.Object3D();

    const rebuildWorld = () => {
        BLOCK_KEYS.forEach(key => {
            if (meshes[key]) {
                scene.remove(meshes[key]);
                meshes[key].dispose();
            }
        });

        const counts: Record<BlockType, number> = {} as any;
        worldData.forEach((type) => {
            counts[type] = (counts[type] || 0) + 1;
        });

        BLOCK_KEYS.forEach(type => {
            if (!counts[type]) return;
            const geo = new THREE.BoxGeometry(1, 1, 1);
            
            const uvData = getUVsForBlock(type);
            const uvAttribute = geo.attributes.uv;
            const setUV = (attr: any, offset: number, uvs: number[]) => {
                 attr.setXY(offset, uvs[0], uvs[1]);
                 attr.setXY(offset+1, uvs[2], uvs[3]);
                 attr.setXY(offset+2, uvs[4], uvs[5]);
                 attr.setXY(offset+3, uvs[6], uvs[7]);
            };
            const uvs = uvData.all ? { top: uvData.all, bottom: uvData.all, side: uvData.all } : uvData as any;
            
            setUV(uvAttribute, 0, uvs.side);
            setUV(uvAttribute, 4, uvs.side);
            setUV(uvAttribute, 8, uvs.top);
            setUV(uvAttribute, 12, uvs.bottom);
            setUV(uvAttribute, 16, uvs.side);
            setUV(uvAttribute, 20, uvs.side);
            geo.attributes.uv.needsUpdate = true;

            const mesh = new THREE.InstancedMesh(geo, standardMaterial, counts[type]);
            mesh.castShadow = type !== BlockType.WATER && type !== BlockType.LAVA; 
            mesh.receiveShadow = true;
            
            if (type === BlockType.WATER || type === BlockType.GLASS) {
                mesh.renderOrder = 1;
            }

            meshes[type] = mesh;
            scene.add(mesh);

            let i = 0;
            worldData.forEach((val, key) => {
                if (val === type) {
                    const [x, y, z] = key.split(',').map(Number);
                    dummy.position.set(x, y, z);
                    dummy.updateMatrix();
                    mesh.setMatrixAt(i++, dummy.matrix);
                }
            });
            mesh.instanceMatrix.needsUpdate = true;
        });
    };

    rebuildWorld();

    // --- INTERACTION HELPER ---
    const raycaster = new THREE.Raycaster();
    const highlightMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.005, 1.005, 1.005),
        new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true, transparent: true, opacity: 0.5 })
    );
    scene.add(highlightMesh);
    highlightMesh.visible = false;

    // --- PHYSICS VARS ---
    const velocity = new THREE.Vector3();
    const keys = { w: false, a: false, s: false, d: false, space: false };
    let lastStepTime = 0;
    
    // --- COLLISION LOGIC ---
    const isSolid = (x: number, y: number, z: number) => {
        const type = worldData.get(getKey(x, y, z));
        return type !== undefined && type !== BlockType.WATER && type !== BlockType.LAVA;
    };

    const isFluid = (x: number, y: number, z: number) => {
         const type = worldData.get(getKey(x, y, z));
         return type === BlockType.WATER || type === BlockType.LAVA;
    };

    const checkCollision = (pos: THREE.Vector3) => {
        const minX = Math.round(pos.x - PLAYER_RADIUS);
        const maxX = Math.round(pos.x + PLAYER_RADIUS);
        const minZ = Math.round(pos.z - PLAYER_RADIUS);
        const maxZ = Math.round(pos.z + PLAYER_RADIUS);
        const minY = Math.round(pos.y - PLAYER_HEIGHT); 
        const maxY = Math.round(pos.y + 0.2); 

        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                for (let y = minY; y <= maxY; y++) { 
                    if (isSolid(x, y, z)) {
                        return true;
                    }
                }
            }
        }
        return false;
    };

    // --- HEALTH LOGIC ---
    const damagePlayer = (amount: number, knockbackDir?: THREE.Vector3) => {
        const now = performance.now();
        if (now - lastDamageTimeRef.current < 500) return; // i-frames
        
        lastDamageTimeRef.current = now;
        playerHealthRef.current = Math.max(0, playerHealthRef.current - amount);
        onPlayerHealthChange(playerHealthRef.current);
        playSound('hurt');

        if (knockbackDir) {
            velocity.add(knockbackDir.multiplyScalar(10));
            velocity.y = 5;
        }

        if (playerHealthRef.current <= 0) {
            // Respawn
            playerHealthRef.current = 20;
            onPlayerHealthChange(20);
            camera.position.set(WORLD_SIZE/2, 40, WORLD_SIZE/2);
            velocity.set(0,0,0);
        }
    };

    const getIntersectedBlock = () => {
        raycaster.setFromCamera(new THREE.Vector2(0,0), camera);
        raycaster.far = REACH_DISTANCE;
        const intersectObjects: THREE.Object3D[] = Object.values(meshes);
        const mobMeshes = mobs.filter(m => m.active).map(m => m.mesh);
        
        let allMobParts: THREE.Object3D[] = [];
        mobMeshes.forEach(m => {
            allMobParts.push(m);
            m.traverse(c => allMobParts.push(c));
        });

        const intersects = raycaster.intersectObjects([...intersectObjects, ...allMobParts], false);
        
        if (intersects.length > 0) {
            const hit = intersects[0];
            let mobRoot = hit.object;
            while(mobRoot.parent && !(mobRoot.parent instanceof THREE.Scene)) {
                mobRoot = mobRoot.parent;
            }
            if (mobs.some(m => m.mesh === mobRoot)) {
                 return { ...hit, object: mobRoot };
            }

            if (hit.object instanceof THREE.InstancedMesh && typeof hit.instanceId === 'number') {
                 return hit;
            }
        }
        return null;
    };

    // Particle System
    const particles: { mesh: THREE.Mesh, vel: THREE.Vector3, life: number }[] = [];
    const spawnParticles = (pos: THREE.Vector3, color: number, count: number) => {
        const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        const mat = new THREE.MeshBasicMaterial({ color: color });
        for(let i=0; i<count; i++) {
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.copy(pos);
            mesh.position.x += (Math.random()-0.5);
            mesh.position.y += (Math.random()-0.5);
            mesh.position.z += (Math.random()-0.5);
            scene.add(mesh);
            particles.push({
                mesh,
                vel: new THREE.Vector3((Math.random()-0.5)*10, (Math.random()-0.5)*10, (Math.random()-0.5)*10),
                life: 1.0
            });
        }
    };

    const onMouseDown = (e: MouseEvent) => {
        if (!controls.isLocked) {
             controls.lock(); 
             return;
        }

        const hit = getIntersectedBlock();
        if (!hit) return;

        // Mob Interaction
        if (!(hit.object instanceof THREE.InstancedMesh)) {
             if (e.button === 0) {
                 const mobIndex = mobs.findIndex(m => m.mesh === hit.object);
                 if (mobIndex !== -1) {
                     const mob = mobs[mobIndex];
                     mob.hp -= 1;
                     mob.lastHitTime = performance.now() / 1000;
                     
                     // Knockback
                     const dir = new THREE.Vector3().subVectors(mob.mesh.position, camera.position).normalize();
                     mob.velocity.add(dir.multiplyScalar(8));
                     mob.velocity.y = 5;

                     playSound('mine'); // Hit sound

                     if (mob.hp <= 0) {
                        spawnParticles(mob.mesh.position, 0xff0000, 10);
                        scene.remove(mob.mesh);
                        mob.active = false;
                        mobs.splice(mobIndex, 1);
                        playSound('mine'); // Death sound
                     }
                 }
             }
             return;
        }

        const mesh = hit.object as THREE.InstancedMesh;
        const instanceId = hit.instanceId!;
        
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(instanceId, matrix);
        const position = new THREE.Vector3().setFromMatrixPosition(matrix);
        
        const bx = Math.round(position.x);
        const by = Math.round(position.y);
        const bz = Math.round(position.z);
        
        const targetBlock = worldData.get(getKey(bx, by, bz));
        if (targetBlock === BlockType.BEDROCK) return; 

        if (e.button === 0) { // Mine
            if (targetBlock) {
                worldData.delete(getKey(bx, by, bz));
                onBlockMine(targetBlock);
                spawnParticles(position, 0x888888, 3);
                playSound('mine');
                rebuildWorld();
            }
        } else if (e.button === 2) { // Place
            if (selectedBlockRef.current === BlockType.AIR) return;

            const face = hit.face;
            if (!face) return;
            
            const nx = bx + Math.round(face.normal.x);
            const ny = by + Math.round(face.normal.y);
            const nz = bz + Math.round(face.normal.z);

            // AABB Check
            const playerPos = camera.position;
            const pMinX = playerPos.x - PLAYER_RADIUS;
            const pMaxX = playerPos.x + PLAYER_RADIUS;
            const pMinZ = playerPos.z - PLAYER_RADIUS;
            const pMaxZ = playerPos.z + PLAYER_RADIUS;
            const pMinY = playerPos.y - PLAYER_HEIGHT;
            const pMaxY = playerPos.y;

            const bMinX = nx - 0.5;
            const bMaxX = nx + 0.5;
            const bMinZ = nz - 0.5;
            const bMaxZ = nz + 0.5;
            const bMinY = ny - 0.5;
            const bMaxY = ny + 0.5;

            const xOverlap = pMinX < bMaxX && pMaxX > bMinX;
            const yOverlap = pMinY < bMaxY && pMaxY > bMinY;
            const zOverlap = pMinZ < bMaxZ && pMaxZ > bMinZ;

            const isLiquidPlace = selectedBlockRef.current === BlockType.WATER || selectedBlockRef.current === BlockType.LAVA;
            
            if (!(xOverlap && yOverlap && zOverlap) || isLiquidPlace) {
                if (onBlockPlace(selectedBlockRef.current)) {
                    worldData.set(getKey(nx, ny, nz), selectedBlockRef.current);
                    playSound('place');
                    rebuildWorld();
                }
            }
        }
    };

    const onKeyDown = (e: KeyboardEvent) => {
        switch(e.code) {
            case 'KeyW': keys.w = true; break;
            case 'KeyA': keys.a = true; break;
            case 'KeyS': keys.s = true; break;
            case 'KeyD': keys.d = true; break;
            case 'Space': keys.space = true; break;
        }
    };
    const onKeyUp = (e: KeyboardEvent) => {
         switch(e.code) {
            case 'KeyW': keys.w = false; break;
            case 'KeyA': keys.a = false; break;
            case 'KeyS': keys.s = false; break;
            case 'KeyD': keys.d = false; break;
            case 'Space': keys.space = false; break;
        }
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousedown', onMouseDown);

    // --- GAME LOOP ---
    let prevTime = performance.now();
    let animationId: number;

    const animate = () => {
        animationId = requestAnimationFrame(animate);

        const time = performance.now();
        const delta = Math.min((time - prevTime) / 1000, 0.1); 
        const now = time / 1000;
        prevTime = time;

        // Animate Clouds
        for(let i=0; i<CLOUD_COUNT; i++) {
            cloudData[i].x += cloudData[i].velocity * delta;
            if (cloudData[i].x > WORLD_SIZE * 2) cloudData[i].x = -WORLD_SIZE * 2;
            
            dummyCloud.position.set(cloudData[i].x, cloudData[i].y, cloudData[i].z);
            dummyCloud.updateMatrix();
            cloudsMesh.setMatrixAt(i, dummyCloud.matrix);
        }
        cloudsMesh.instanceMatrix.needsUpdate = true;

        // Animate Particles
        for(let i=particles.length-1; i>=0; i--) {
            const p = particles[i];
            p.life -= delta * 2;
            p.vel.y -= GRAVITY * delta * 0.5;
            p.mesh.position.addScaledVector(p.vel, delta);
            p.mesh.rotation.x += delta;
            p.mesh.rotation.y += delta;
            p.mesh.scale.setScalar(p.life * 0.2);
            if (p.life <= 0) {
                scene.remove(p.mesh);
                particles.splice(i, 1);
            }
        }

        if (controls.isLocked) {
            const headInFluid = isFluid(Math.round(camera.position.x), Math.round(camera.position.y), Math.round(camera.position.z));
            const feetInFluid = isFluid(Math.round(camera.position.x), Math.round(camera.position.y - 1), Math.round(camera.position.z));
            const isInFluid = headInFluid || feetInFluid;

            const fluidType = worldData.get(getKey(Math.round(camera.position.x), Math.round(camera.position.y - 1), Math.round(camera.position.z)));

            // Damage from Lava
            if (fluidType === BlockType.LAVA) {
                damagePlayer(1);
            }

            const forward = new THREE.Vector3();
            const right = new THREE.Vector3();
            
            camera.getWorldDirection(forward);
            forward.y = 0;
            forward.normalize();
            right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

            const inputVector = new THREE.Vector3();
            if (keys.w) inputVector.add(forward);
            if (keys.s) inputVector.sub(forward);
            if (keys.d) inputVector.add(right);
            if (keys.a) inputVector.sub(right);
            
            if (inputVector.length() > 0) inputVector.normalize();

            let speed = MOVE_SPEED;
            let gravity = GRAVITY;
            
            if (isInFluid) {
                speed *= 0.6;
                gravity *= 0.2;
                velocity.x = inputVector.x * speed;
                velocity.z = inputVector.z * speed;
                
                velocity.y -= gravity * delta;
                if (keys.space) {
                    velocity.y = 4.0; 
                }
                velocity.y = Math.max(velocity.y, -4.0);
                
                if (velocity.lengthSq() > 1 && Math.random() < 0.05) playSound('splash');

            } else {
                velocity.x = inputVector.x * speed;
                velocity.z = inputVector.z * speed;
                velocity.y -= gravity * delta;

                if (keys.space) {
                    const feetY = camera.position.y - PLAYER_HEIGHT;
                    let isGrounded = false;
                    const minX = Math.round(camera.position.x - PLAYER_RADIUS);
                    const maxX = Math.round(camera.position.x + PLAYER_RADIUS);
                    const minZ = Math.round(camera.position.z - PLAYER_RADIUS);
                    const maxZ = Math.round(camera.position.z + PLAYER_RADIUS);
                    const checkY = Math.round(feetY - 0.1);

                    for(let x=minX; x<=maxX; x++) {
                        for(let z=minZ; z<=maxZ; z++) {
                            if (isSolid(x, checkY, z)) isGrounded = true;
                        }
                    }

                    if (isGrounded && velocity.y <= 0) {
                        velocity.y = JUMP_FORCE;
                        playSound('jump');
                    }
                }

                if ((keys.w || keys.a || keys.s || keys.d) && velocity.y === 0) {
                    if (time - lastStepTime > 400) { 
                         playSound('step');
                         lastStepTime = time;
                    }
                }
            }

            camera.position.x += velocity.x * delta;
            if (camera.position.x < 1 || camera.position.x > WORLD_SIZE - 1 || checkCollision(camera.position)) {
                camera.position.x -= velocity.x * delta;
                velocity.x = 0;
            }

            camera.position.z += velocity.z * delta;
            if (camera.position.z < 1 || camera.position.z > WORLD_SIZE - 1 || checkCollision(camera.position)) {
                camera.position.z -= velocity.z * delta;
                velocity.z = 0;
            }

            const ySteps = 2;
            const yDelta = delta / ySteps;
            for(let i=0; i<ySteps; i++) {
                camera.position.y += velocity.y * yDelta;
                if (checkCollision(camera.position)) {
                    camera.position.y -= velocity.y * yDelta;
                    velocity.y = 0;
                    break; 
                }
            }
            
            // Void Damage
            if (camera.position.y < -10) {
                 damagePlayer(5);
                 // If not dead, bounce them up slightly so they don't get stuck in damage loop too fast
                 velocity.y = 10;
            }

            // --- MOB LOGIC ---
            mobs.forEach(mob => {
                if (!mob.active) return;
                
                // Damage Flash Logic
                const timeSinceHit = now - mob.lastHitTime;
                if (timeSinceHit < 0.2) {
                    mob.mesh.traverse((child) => {
                        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                            child.material.emissive.setHex(0xff0000);
                            child.material.emissiveIntensity = 1.0;
                        }
                    });
                } else {
                     mob.mesh.traverse((child) => {
                        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                            child.material.emissive.setHex(0x000000);
                            child.material.emissiveIntensity = 0;
                        }
                    });
                }

                let isMoving = false;
                if (mob.type === MobType.ZOMBIE) {
                    const dist = mob.mesh.position.distanceTo(camera.position);
                    if (dist < 15) {
                        const dir = new THREE.Vector3().subVectors(camera.position, mob.mesh.position).normalize();
                        mob.velocity.x += dir.x * 20 * delta; // Accelerate towards player
                        mob.velocity.z += dir.z * 20 * delta;
                        
                        // Attack Player
                        if (dist < 1.5) {
                            damagePlayer(3, dir); // 1.5 hearts damage + knockback
                        }

                        // Cap speed
                        const maxSpeed = 3.5;
                        if (mob.velocity.length() > maxSpeed) {
                            mob.velocity.clampLength(0, maxSpeed);
                        }

                        mob.mesh.lookAt(camera.position.x, mob.mesh.position.y, camera.position.z);
                        isMoving = true;
                        
                        if (mob.animParts.leftArm) mob.animParts.leftArm.rotation.x = -Math.PI/2 + Math.sin(now * 5) * 0.1;
                        if (mob.animParts.rightArm) mob.animParts.rightArm.rotation.x = -Math.PI/2 - Math.sin(now * 5) * 0.1;
                    } else {
                         mob.velocity.x *= 0.95;
                         mob.velocity.z *= 0.95;
                    }
                } else {
                    if (Math.random() < 0.02) {
                         const speed = 2;
                         mob.velocity.x = (Math.random()-0.5)*speed;
                         mob.velocity.z = (Math.random()-0.5)*speed;
                         mob.mesh.rotation.y = Math.atan2(mob.velocity.x, mob.velocity.z);
                    }
                    if (mob.velocity.lengthSq() > 0.1) isMoving = true;
                }

                if (isMoving) {
                    const speed = 10;
                    const angle = Math.sin(now * speed) * 0.5;
                    if (mob.animParts.leftLeg) mob.animParts.leftLeg.rotation.x = angle;
                    if (mob.animParts.rightLeg) mob.animParts.rightLeg.rotation.x = -angle;
                    if (mob.animParts.backLeft) mob.animParts.backLeft.rotation.x = -angle;
                    if (mob.animParts.backRight) mob.animParts.backRight.rotation.x = angle;
                }

                mob.velocity.y -= GRAVITY * delta;
                mob.mesh.position.y += mob.velocity.y * delta;
                
                const my = Math.round(mob.mesh.position.y - 0.4); 
                const mx = Math.round(mob.mesh.position.x);
                const mz = Math.round(mob.mesh.position.z);
                
                if (isSolid(mx, my, mz) || my < 0) { 
                    mob.mesh.position.y = my + 0.4 + 0.5; 
                    mob.velocity.y = 0;
                    if (mob.velocity.lengthSq() > 0.1 && Math.random() < 0.1) {
                         mob.velocity.y = 6;
                    }
                }

                mob.mesh.position.x += mob.velocity.x * delta;
                mob.mesh.position.z += mob.velocity.z * delta;

                if (mob.mesh.position.x < 1) mob.mesh.position.x = 1;
                if (mob.mesh.position.x > WORLD_SIZE-1) mob.mesh.position.x = WORLD_SIZE-1;
                if (mob.mesh.position.z < 1) mob.mesh.position.z = 1;
                if (mob.mesh.position.z > WORLD_SIZE-1) mob.mesh.position.z = WORLD_SIZE-1;
            });

            const hit = getIntersectedBlock();
            if (hit && hit.object instanceof THREE.InstancedMesh) { 
                 const mesh = hit.object as THREE.InstancedMesh;
                 const matrix = new THREE.Matrix4();
                 mesh.getMatrixAt(hit.instanceId!, matrix);
                 const pos = new THREE.Vector3().setFromMatrixPosition(matrix);
                 
                 highlightMesh.position.set(Math.round(pos.x), Math.round(pos.y), Math.round(pos.z));
                 highlightMesh.visible = true;
                 
                 const type = worldData.get(getKey(Math.round(pos.x), Math.round(pos.y), Math.round(pos.z)));
                 if (type) onHoverBlockChange(type);
            } else {
                highlightMesh.visible = false;
                onHoverBlockChange(null);
            }
        }

        renderer.render(scene, camera);
    };

    animate();

    const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
        window.removeEventListener('resize', onResize);
        document.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keyup', onKeyUp);
        document.removeEventListener('mousedown', onMouseDown);
        
        controls.removeEventListener('lock', handleLockChange);
        controls.removeEventListener('unlock', handleLockChange);
        controls.dispose();
        
        mountRef.current?.removeChild(renderer.domElement);
        cancelAnimationFrame(animationId);
    };
  }, []); 

  return <div ref={mountRef} className="absolute inset-0 z-0" />;
};

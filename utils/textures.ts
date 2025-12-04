import * as THREE from 'three';
import { BlockType } from '../types';

export const createTextureAtlas = (): { material: THREE.MeshLambertMaterial, uvMap: Record<BlockType, number> } => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const tileSize = 64;
  const tilesPerRow = 4;
  const rows = 4;
  
  canvas.width = tileSize * tilesPerRow;
  canvas.height = tileSize * rows;

  if (!ctx) throw new Error("Could not create canvas context");

  const drawRect = (x: number, y: number, color: string, noise = true) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
    
    if (noise) {
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
        ctx.fillRect(
          x * tileSize + Math.random() * tileSize,
          y * tileSize + Math.random() * tileSize,
          2, 2
        );
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.1})`;
         ctx.fillRect(
          x * tileSize + Math.random() * tileSize,
          y * tileSize + Math.random() * tileSize,
          2, 2
        );
      }
    }
  };

  // Row 0
  drawRect(0, 0, '#4C9A2A'); // Grass Top
  drawRect(1, 0, '#795548'); // Dirt/Side
  ctx.fillStyle = '#4C9A2A'; 
  ctx.fillRect(1 * tileSize, 0, tileSize, tileSize / 4);
  drawRect(2, 0, '#795548'); // Dirt
  drawRect(3, 0, '#9E9E9E'); // Stone

  // Row 1
  drawRect(0, 1, '#5D4037'); // Wood Side
  drawRect(1, 1, '#8D6E63'); // Wood Top
  drawRect(2, 1, '#388E3C'); // Leaves
  drawRect(3, 1, '#FBC02D'); // Sand

  // Row 2
  drawRect(0, 2, '#D7CCC8'); // Planks
  ctx.fillStyle = '#A1887F'; // Plank lines
  ctx.fillRect(0, 2 * tileSize + 15, tileSize, 2);
  ctx.fillRect(0, 2 * tileSize + 31, tileSize, 2);
  ctx.fillRect(0, 2 * tileSize + 47, tileSize, 2);

  drawRect(1, 2, '#D32F2F'); // Brick
  ctx.fillStyle = '#E0E0E0'; // Brick lines
  for(let i=0; i<4; i++) ctx.fillRect(1 * tileSize, 2 * tileSize + (i*16), tileSize, 2);

  drawRect(2, 2, '#E0F7FA', false); // Glass
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#B2EBF2';
  ctx.strokeRect(2 * tileSize + 4, 2 * tileSize + 4, tileSize - 8, tileSize - 8);

  // Bedrock
  drawRect(3, 2, '#111111'); 
  ctx.fillStyle = '#333333';
  for(let i=0; i<5; i++) {
      ctx.fillRect(3 * tileSize + Math.random()*50, 2 * tileSize + Math.random()*50, 10, 10);
  }

  // Row 3 (Fluids)
  // Water
  ctx.clearRect(0, 3 * tileSize, tileSize, tileSize);
  ctx.fillStyle = 'rgba(25, 118, 210, 0.6)'; // More transparent blue
  ctx.fillRect(0, 3 * tileSize, tileSize, tileSize);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  for(let i=0; i<8; i++) ctx.fillRect(0 * tileSize + Math.random()*tileSize, 3 * tileSize + Math.random()*tileSize, 8, 2);
  
  // Lava
  drawRect(1, 3, '#FF5722', false);
  ctx.fillStyle = '#FFEB3B';
  for(let i=0; i<20; i++) ctx.fillRect(1 * tileSize + Math.random()*tileSize, 3 * tileSize + Math.random()*tileSize, 4, 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshLambertMaterial({ 
    map: texture, 
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide // Important for water visibility
  });

  const uvMap: Record<BlockType, number> = {
    [BlockType.AIR]: -1,
    [BlockType.GRASS]: 0, 
    [BlockType.DIRT]: 2,
    [BlockType.STONE]: 3,
    [BlockType.WOOD]: 4,
    [BlockType.LEAVES]: 6,
    [BlockType.SAND]: 7,
    [BlockType.PLANKS]: 8,
    [BlockType.BRICK]: 9,
    [BlockType.GLASS]: 10,
    [BlockType.BEDROCK]: 11,
    [BlockType.WATER]: 12,
    [BlockType.LAVA]: 13,
  };

  return { material, uvMap };
};

export const getUVsForBlock = (block: BlockType) => {
    const xStep = 1 / 4;
    const yStep = 1 / 4; 
    
    const getUV = (xIndex: number, yIndex: number) => {
        const y = 1 - ((yIndex + 1) * yStep);
        const x = xIndex * xStep;
        return [
            x, y,
            x + xStep, y,
            x, y + yStep,
            x + xStep, y + yStep,
        ];
    };

    switch (block) {
        case BlockType.GRASS:
            return { top: getUV(0, 0), bottom: getUV(2, 0), side: getUV(1, 0) };
        case BlockType.DIRT: return { all: getUV(2, 0) };
        case BlockType.STONE: return { all: getUV(3, 0) };
        case BlockType.WOOD:
             return { top: getUV(1, 1), bottom: getUV(1, 1), side: getUV(0, 1) };
        case BlockType.LEAVES: return { all: getUV(2, 1) };
        case BlockType.SAND: return { all: getUV(3, 1) };
        case BlockType.PLANKS: return { all: getUV(0, 2) };
        case BlockType.BRICK: return { all: getUV(1, 2) };
        case BlockType.GLASS: return { all: getUV(2, 2) };
        case BlockType.BEDROCK: return { all: getUV(3, 2) };
        case BlockType.WATER: return { all: getUV(0, 3) };
        case BlockType.LAVA: return { all: getUV(1, 3) };
        default: return { all: getUV(2, 0) };
    }
}
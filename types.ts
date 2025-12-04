export enum BlockType {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  WOOD = 4,
  LEAVES = 5,
  SAND = 6,
  PLANKS = 7,
  BRICK = 8,
  GLASS = 9,
  WATER = 10,
  LAVA = 11,
  BEDROCK = 12,
}

export const BLOCK_KEYS = [
  BlockType.GRASS,
  BlockType.DIRT,
  BlockType.STONE,
  BlockType.WOOD,
  BlockType.LEAVES,
  BlockType.SAND,
  BlockType.PLANKS,
  BlockType.BRICK,
  BlockType.GLASS,
  BlockType.WATER,
  BlockType.LAVA,
  BlockType.BEDROCK
];

export const BLOCK_NAMES: Record<BlockType, string> = {
  [BlockType.AIR]: 'Air',
  [BlockType.GRASS]: 'Grass Block',
  [BlockType.DIRT]: 'Dirt',
  [BlockType.STONE]: 'Stone',
  [BlockType.WOOD]: 'Oak Log',
  [BlockType.LEAVES]: 'Oak Leaves',
  [BlockType.SAND]: 'Sand',
  [BlockType.PLANKS]: 'Oak Planks',
  [BlockType.BRICK]: 'Bricks',
  [BlockType.GLASS]: 'Glass',
  [BlockType.WATER]: 'Water',
  [BlockType.LAVA]: 'Lava',
  [BlockType.BEDROCK]: 'Bedrock',
};

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}
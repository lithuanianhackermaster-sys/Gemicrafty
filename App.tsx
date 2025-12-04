
import React, { useState, useRef, useEffect } from 'react';
import { VoxelEngine } from './components/VoxelEngine';
import { UIOverlay } from './components/UIOverlay';
import { BlockType, BLOCK_KEYS } from './types';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls';

// Initial inventory state (Survival Mode)
const INITIAL_INVENTORY: Record<string, number> = {
  [BlockType.GRASS]: 10,
  [BlockType.DIRT]: 20,
  [BlockType.STONE]: 20,
  [BlockType.WOOD]: 10,
  [BlockType.LEAVES]: 0,
  [BlockType.SAND]: 10,
  [BlockType.PLANKS]: 30,
  [BlockType.BRICK]: 20,
  [BlockType.GLASS]: 10,
  [BlockType.WATER]: 5,
  [BlockType.LAVA]: 5,
  [BlockType.BEDROCK]: 10,
};

const App: React.FC = () => {
  const [isLocked, setIsLocked] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<BlockType>(BlockType.GRASS);
  const [hoveredBlock, setHoveredBlock] = useState<BlockType | null>(null);
  const [controlsRef, setControlsRef] = useState<PointerLockControls | null>(null);
  
  // Game State
  const [inventory, setInventory] = useState<Record<string, number>>(INITIAL_INVENTORY);
  const [health, setHealth] = useState(20);

  // Refs for synchronous access inside the game loop
  const inventoryRef = useRef(inventory);
  
  useEffect(() => {
    inventoryRef.current = inventory;
  }, [inventory]);

  const handleBlockMine = (type: BlockType) => {
    // Cannot pick up liquids or bedrock
    if (type === BlockType.WATER || type === BlockType.LAVA || type === BlockType.BEDROCK) return;
    
    setInventory(prev => ({
      ...prev,
      [type]: (prev[type] || 0) + 1
    }));
  };

  const handleBlockPlace = (type: BlockType): boolean => {
    if ((inventoryRef.current[type] || 0) > 0) {
      setInventory(prev => ({
        ...prev,
        [type]: Math.max(0, (prev[type] || 0) - 1)
      }));
      return true;
    }
    return false;
  };

  const handlePlayerDamage = (newHealth: number) => {
      setHealth(newHealth);
  };

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden font-sans">
      <VoxelEngine 
        onLockChange={setIsLocked}
        selectedBlock={selectedBlock}
        onHoverBlockChange={setHoveredBlock}
        setControlsRef={setControlsRef}
        onBlockMine={handleBlockMine}
        onBlockPlace={handleBlockPlace}
        onPlayerHealthChange={handlePlayerDamage}
      />
      <UIOverlay 
        isLocked={isLocked}
        selectedBlock={selectedBlock}
        onSelectBlock={setSelectedBlock}
        hoveredBlock={hoveredBlock}
        controlsRef={controlsRef}
        inventory={inventory}
        health={health}
      />
    </div>
  );
};

export default App;

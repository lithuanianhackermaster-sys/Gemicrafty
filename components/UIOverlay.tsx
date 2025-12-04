
import React, { useEffect, useState } from 'react';
import { BlockType, BLOCK_KEYS, BLOCK_NAMES } from '../types';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls';
import { getBlockDescription } from '../services/geminiService';

interface UIOverlayProps {
  isLocked: boolean;
  selectedBlock: BlockType;
  onSelectBlock: (b: BlockType) => void;
  hoveredBlock: BlockType | null;
  controlsRef: PointerLockControls | null;
  inventory: Record<string, number>;
  health: number;
}

export const UIOverlay: React.FC<UIOverlayProps> = ({ 
  isLocked, 
  selectedBlock, 
  onSelectBlock,
  hoveredBlock,
  controlsRef,
  inventory,
  health
}) => {
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [showDamage, setShowDamage] = useState(false);
  const [prevHealth, setPrevHealth] = useState(health);

  useEffect(() => {
    if (health < prevHealth) {
        setShowDamage(true);
        const t = setTimeout(() => setShowDamage(false), 200);
        return () => clearTimeout(t);
    }
    setPrevHealth(health);
  }, [health, prevHealth]);

  useEffect(() => {
    const handleKey = async (e: KeyboardEvent) => {
        if (e.key >= '1' && e.key <= '9') {
            const index = parseInt(e.key) - 1;
            if (index < BLOCK_KEYS.length) {
                onSelectBlock(BLOCK_KEYS[index]);
            }
        }
        
        if (e.code === 'KeyG' && hoveredBlock && isLocked) {
            setLoadingAi(true);
            controlsRef?.unlock();
            const desc = await getBlockDescription(hoveredBlock);
            setAiResponse(desc);
            setLoadingAi(false);
        }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hoveredBlock, isLocked, controlsRef, onSelectBlock]);

  const handleResume = (e: React.MouseEvent) => {
      controlsRef?.lock();
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-4">
      
      {/* Damage Vignette */}
      <div className={`absolute inset-0 pointer-events-none transition-opacity duration-100 bg-red-600 mix-blend-multiply ${showDamage ? 'opacity-40' : 'opacity-0'}`} />

      {/* Top Left Title Only */}
      <div className="flex flex-col gap-2 items-start pointer-events-auto">
        <h1 className="text-white font-bold text-xl drop-shadow-md tracking-wider">GeminiCraft</h1>
      </div>

      {/* Crosshair */}
      <div id="crosshair" className="border-2 border-white/80 w-4 h-4 rounded-full bg-black/20" />

      {/* Target Info */}
      {hoveredBlock && isLocked && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-8 text-white/90 font-semibold drop-shadow-lg text-lg">
              {BLOCK_NAMES[hoveredBlock]}
          </div>
      )}

      {/* AI Guide Modal */}
      {(aiResponse || loadingAi) && !isLocked && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center pointer-events-auto backdrop-blur-sm">
          <div className="bg-gray-800 border-2 border-gray-600 p-6 rounded-lg max-w-lg w-full text-center text-white shadow-2xl">
            {aiResponse ? (
                <div className="mb-4">
                    <h2 className="text-2xl font-bold text-yellow-400 mb-2">The Guide Says:</h2>
                    <p className="text-lg italic text-gray-300">"{aiResponse}"</p>
                    <button 
                        className="mt-6 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-white font-bold transition"
                        onClick={() => { 
                            setAiResponse(null); 
                            controlsRef?.lock(); 
                        }}
                    >
                        Close
                    </button>
                </div>
            ) : (
                <div className="flex flex-col items-center">
                    <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p>Consulting the ancient scrolls...</p>
                </div>
            )}
          </div>
        </div>
      )}

      {/* Click-to-Resume Layer */}
      {!isLocked && !aiResponse && !loadingAi && (
          <div 
            className="absolute inset-0 pointer-events-auto z-0" 
            onClick={handleResume}
            style={{ cursor: 'pointer' }}
          />
      )}

      {/* Bottom HUD */}
      <div className="flex flex-col items-center mb-4 pointer-events-auto z-10">
        
        {/* Heart Bar */}
        <div className="flex gap-1 mb-2">
            {Array.from({ length: 10 }).map((_, i) => {
                const heartValue = (i + 1) * 2;
                let type = 'empty';
                if (health >= heartValue) type = 'full';
                else if (health >= heartValue - 1) type = 'half';
                
                return (
                    <div key={i} className="w-6 h-6 drop-shadow-md">
                        {type === 'full' && (
                           <svg viewBox="0 0 24 24" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2">
                               <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                           </svg>
                        )}
                        {type === 'half' && (
                           <div className="relative">
                               <svg viewBox="0 0 24 24" fill="#333" stroke="none" className="opacity-50">
                                   <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                               </svg>
                               <svg viewBox="0 0 24 24" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2" className="absolute top-0 left-0" style={{ clipPath: 'polygon(0 0, 50% 0, 50% 100%, 0% 100%)' }}>
                                   <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                               </svg>
                           </div>
                        )}
                        {type === 'empty' && (
                           <svg viewBox="0 0 24 24" fill="#333" stroke="#555" strokeWidth="2" className="opacity-80">
                               <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                           </svg>
                        )}
                    </div>
                )
            })}
        </div>

        {/* Hotbar */}
        <div className="bg-gray-900/80 p-2 rounded-lg flex gap-2 border-2 border-gray-700 backdrop-blur">
          {BLOCK_KEYS.map((block, i) => (
            <button
              key={block}
              onMouseDown={(e) => {
                  e.stopPropagation(); 
                  onSelectBlock(block);
              }}
              className={`w-12 h-12 border-4 transition-all relative group
                ${selectedBlock === block 
                    ? 'border-white scale-110 z-10' 
                    : 'border-gray-600 hover:border-gray-400 opacity-80 hover:opacity-100'}`}
              style={{ backgroundColor: getBlockColor(block) }}
            >
              <span className="absolute -top-2 left-1 text-xs text-white drop-shadow-md font-bold">{i + 1}</span>
              <span className="absolute bottom-0 right-1 text-xs text-white drop-shadow-md font-mono font-bold">
                  {inventory[block] || 0}
              </span>
              <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap pointer-events-none">
                  {BLOCK_NAMES[block]}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const getBlockColor = (type: BlockType): string => {
    switch(type) {
        case BlockType.GRASS: return '#4C9A2A';
        case BlockType.DIRT: return '#795548';
        case BlockType.STONE: return '#9E9E9E';
        case BlockType.WOOD: return '#5D4037';
        case BlockType.LEAVES: return '#388E3C';
        case BlockType.SAND: return '#FBC02D';
        case BlockType.PLANKS: return '#D7CCC8';
        case BlockType.BRICK: return '#D32F2F';
        case BlockType.GLASS: return '#E0F7FA';
        default: return '#000';
    }
}

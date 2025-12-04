import { GoogleGenAI } from "@google/genai";
import { BlockType, BLOCK_NAMES } from "../types";

// Initialize Gemini
// Note: Ensure process.env.API_KEY is available in your environment.
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getBlockDescription = async (blockType: BlockType): Promise<string> => {
  const blockName = BLOCK_NAMES[blockType];
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `You are a mystical guide in a voxel block game. 
      The player is examining a block of type: "${blockName}".
      
      Provide a single, short, witty, or lore-filled sentence about this block. 
      Then provide one potential crafting or building use.
      Keep it under 40 words total.
      Format: "Description. Use: Usage."`,
    });

    return response.text.trim();
  } catch (error) {
    console.error("Gemini API Error:", error);
    return `The magical energies are weak. This is merely ${blockName}.`;
  }
};
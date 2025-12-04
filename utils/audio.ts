// Simple procedural audio generator
const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();

const createNoiseBuffer = () => {
  const bufferSize = ctx.sampleRate * 2; // 2 seconds
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
};

let noiseBuffer: AudioBuffer | null = null;

const initAudio = () => {
    if (!noiseBuffer) {
        noiseBuffer = createNoiseBuffer();
    }
    if (ctx.state === 'suspended') {
        ctx.resume();
    }
};

export const playSound = (type: 'step' | 'mine' | 'place' | 'jump' | 'splash' | 'hurt') => {
  initAudio();
  
  const gainNode = ctx.createGain();
  gainNode.connect(ctx.destination);
  const t = ctx.currentTime;
  
  if (type === 'step') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    // Low pass filter for thud
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 150;
    
    src.connect(filter);
    filter.connect(gainNode);
    
    gainNode.gain.setValueAtTime(0.2, t);
    gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
    
    src.start();
    src.stop(t + 0.1);
  } else if (type === 'mine') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 500;

    src.connect(filter);
    filter.connect(gainNode);

    gainNode.gain.setValueAtTime(0.2, t);
    gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
    
    src.start();
    src.stop(t + 0.15);
  } else if (type === 'place') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, t);
      osc.connect(gainNode);
      
      gainNode.gain.setValueAtTime(0.3, t);
      gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.05);
      
      osc.start();
      osc.stop(t + 0.05);
  } else if (type === 'jump') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.linearRampToValueAtTime(250, t + 0.1);
      osc.connect(gainNode);
      
      gainNode.gain.setValueAtTime(0.2, t);
      gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
      
      osc.start();
      osc.stop(t + 0.2);
  } else if (type === 'splash') {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      src.connect(filter);
      filter.connect(gainNode);
      gainNode.gain.setValueAtTime(0.4, t);
      gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.4);
      src.start();
      src.stop(t + 0.4);
  } else if (type === 'hurt') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, t);
      osc.frequency.exponentialRampToValueAtTime(50, t + 0.3);
      osc.connect(gainNode);
      gainNode.gain.setValueAtTime(0.5, t);
      gainNode.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
      osc.start();
      osc.stop(t + 0.3);
  }
};
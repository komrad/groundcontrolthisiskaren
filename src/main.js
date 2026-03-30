/**
 * main.js — Entry point for Ground Control, This is Karen.
 *
 * Wires together: game state, flight manifest, modules, UI, voice, audio.
 * Manages screen flow: title → briefing → game → end.
 */

import GameState from './game/GameState.js';
import FlightManifest from './game/FlightManifest.js';
import FuelLineValves from './game/modules/FuelLineValves.js';
import RadioFrequency from './game/modules/RadioFrequency.js';
import CircuitBreaker from './game/modules/CircuitBreaker.js';
import ModuleRenderer from './game/ModuleRenderer.js';
import CockpitUI from './ui/CockpitUI.js';
import Timer from './ui/Timer.js';
import StrikeIndicator from './ui/StrikeIndicator.js';
import { HumeClient } from './voice/HumeClient.js';
import { RadioFilter } from './voice/RadioFilter.js';
import { TranscriptStore } from './voice/TranscriptStore.js';
import { SoundManager } from './audio/SoundManager.js';

// ═══════════════════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════════════════

let gameState, manifest, fuelModule, radioModule, circuitModule;
let cockpitUI, timer, strikeIndicator, moduleRenderer;
let voiceClient, radioFilter, transcriptStore, soundManager;
let audioCtx;

let currentFrequency = 121.00;
let radioStartTime = 0;
let signalAnimFrame = null;
let useVoice = false;
let micStream = null;
let micProcessor = null;

// Audio playback queue for Karen's voice chunks
let karenNextPlayTime = 0;
let karenIsPlaying = false;
let karenFilterConnected = false;

// DOM references
const titleScreen = document.getElementById('title-screen');
const briefingScreen = document.getElementById('briefing-screen');
const gameContainer = document.getElementById('game-container');
const endScreen = document.getElementById('end-screen');
const apiKeyInput = document.getElementById('api-key-input');
const startBtn = document.getElementById('start-btn');
const skipVoiceBtn = document.getElementById('skip-voice-btn');
const endTitle = document.getElementById('end-title');
const endStats = document.getElementById('end-stats');
const endTranscript = document.getElementById('end-transcript');
const configIdInput = document.getElementById('config-id-input');
const downloadBtn = document.getElementById('download-btn');
const restartBtn = document.getElementById('restart-btn');

// ═══════════════════════════════════════════════════════════════
//  TITLE SCREEN
// ═══════════════════════════════════════════════════════════════

startBtn.addEventListener('click', () => {
  const apiKey = apiKeyInput.value.trim();
  const configId = configIdInput.value.trim();
  if (!apiKey) {
    apiKeyInput.style.borderColor = '#ef4444';
    apiKeyInput.placeholder = 'API key required for voice!';
    return;
  }
  if (!configId) {
    configIdInput.style.borderColor = '#ef4444';
    configIdInput.placeholder = 'Config ID required!';
    return;
  }
  useVoice = true;
  startGame(apiKey, configId);
});

skipVoiceBtn.addEventListener('click', () => {
  useVoice = false;
  startGame(null);
});

restartBtn.addEventListener('click', () => {
  location.reload();
});

// ═══════════════════════════════════════════════════════════════
//  GAME START
// ═══════════════════════════════════════════════════════════════

async function startGame(apiKey, configId) {
  // Hide title
  titleScreen.classList.add('hidden');

  // Show briefing
  briefingScreen.classList.add('active');

  // Initialize audio context on user gesture
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  // Initialize all systems while briefing shows
  initSystems();
  generateRound();
  buildUI();

  // Wait for briefing
  await delay(3000);
  briefingScreen.classList.remove('active');
  briefingScreen.style.display = 'none';

  // Show game
  gameContainer.classList.add('active');

  // Start audio
  await soundManager.resume();
  soundManager.startAmbient();

  // Start voice if enabled
  if (useVoice && apiKey) {
    await startVoice(apiKey, configId);
  }

  // Start the timer
  gameState.start();
}

// ═══════════════════════════════════════════════════════════════
//  INITIALIZATION
// ═══════════════════════════════════════════════════════════════

function initSystems() {
  gameState = new GameState();
  manifest = new FlightManifest();
  fuelModule = new FuelLineValves();
  radioModule = new RadioFrequency();
  circuitModule = new CircuitBreaker();
  moduleRenderer = new ModuleRenderer();
  cockpitUI = new CockpitUI();
  timer = new Timer();
  strikeIndicator = new StrikeIndicator();
  soundManager = new SoundManager(audioCtx);
  transcriptStore = new TranscriptStore();
  voiceClient = new HumeClient();
  radioFilter = new RadioFilter(audioCtx);

  // Store manifest in transcript
  transcriptStore.setMetadata({ flight_manifest: manifest.toJSON() });

  // Wire up game state events
  gameState.on('tick', onTick);
  gameState.on('strike', onStrike);
  gameState.on('moduleComplete', onModuleComplete);
  gameState.on('win', onGameEnd);
  gameState.on('lose', onGameEnd);
}

function generateRound() {
  fuelModule.generate(manifest);
  radioModule.generate();
  circuitModule.generate();
  currentFrequency = 121.00;
  radioStartTime = performance.now();
}

function buildUI() {
  cockpitUI.create(gameContainer);
  cockpitUI.setManifest(manifest);

  timer.create(cockpitUI.getTimerContainer());
  strikeIndicator.create(cockpitUI.getStrikeContainer());

  const [fuelContainer, radioContainer, circuitContainer] = cockpitUI.getModuleContainers();

  // Render fuel lines
  renderFuelModule(fuelContainer);

  // Render radio
  renderRadioModule(radioContainer);

  // Render circuit breaker
  renderCircuitModule(circuitContainer);

  // Start signal lamp animation loop
  startSignalAnimation(radioContainer);
}

// ═══════════════════════════════════════════════════════════════
//  MODULE RENDERING
// ═══════════════════════════════════════════════════════════════

function renderFuelModule(container) {
  if (!container) container = cockpitUI.getModuleContainers()[0];
  const state = fuelModule.getState();
  moduleRenderer.renderFuelLines(container, {
    lines: state.lines,
    closedIndex: null,
    solved: state.solved,
    wrongIndex: null,
  }, (valveIndex) => {
    if (state.solved || gameState.isOver) return;
    const result = fuelModule.checkAnswer(valveIndex);
    if (result.correct) {
      soundManager.valveCorrect();
      gameState.completeModule(0);
      renderFuelModule(container);
      if (useVoice) voiceClient.sendGameEvent('The pilot successfully closed the correct fuel valve! Module 1 solved.');
    } else {
      soundManager.valveWrong();
      gameState.addStrike();
      // Flash wrong valve then re-render
      moduleRenderer.renderFuelLines(container, {
        lines: fuelModule.getState().lines,
        closedIndex: null,
        solved: false,
        wrongIndex: valveIndex,
      }, () => {});
      setTimeout(() => renderFuelModule(container), 800);
      if (useVoice) voiceClient.sendGameEvent('The pilot closed the WRONG fuel valve! They got a strike.');
    }
  });
}

function renderRadioModule(container) {
  if (!container) container = cockpitUI.getModuleContainers()[1];
  const state = radioModule.getState();
  const flashState = radioModule.getCurrentFlashState(performance.now() - radioStartTime);

  moduleRenderer.renderRadio(container, {
    frequency: currentFrequency,
    solved: state.solved,
    lampOn: flashState.on,
  }, {
    onTune: (delta) => {
      if (state.solved || gameState.isOver) return;
      currentFrequency = Math.round((currentFrequency + delta) * 100) / 100;
      currentFrequency = Math.max(118.00, Math.min(124.00, currentFrequency));
      soundManager.radioTuneClick();
      moduleRenderer.updateFrequencyDisplay(container, currentFrequency);
    },
    onTransmit: () => {
      if (state.solved || gameState.isOver) return;
      const result = radioModule.checkAnswer(currentFrequency);
      if (result.correct) {
        soundManager.txSuccess();
        gameState.completeModule(1);
        stopSignalAnimation();
        renderRadioModule(container);
        if (useVoice) voiceClient.sendGameEvent(`The pilot correctly tuned to ${result.word} (${result.correctFrequency} MHz)! Module 2 solved.`);
      } else {
        soundManager.txFailure();
        gameState.addStrike();
        if (useVoice) voiceClient.sendGameEvent(`The pilot transmitted on the WRONG frequency (${currentFrequency} MHz)! They got a strike.`);
      }
    },
  });
}

function renderCircuitModule(container) {
  if (!container) container = cockpitUI.getModuleContainers()[2];
  const state = circuitModule.getState();

  moduleRenderer.renderCircuitBreaker(container, {
    labels: state.labels,
    displayValue: state.displayValue,
    stage: state.currentStage,
    flippedPositions: [],
    solved: state.solved,
    wrongPosition: null,
  }, (position) => {
    if (state.solved || gameState.isOver) return;
    const result = circuitModule.checkAnswer(position);
    if (result.correct) {
      soundManager.breakerCorrect();
      if (result.solved) {
        gameState.completeModule(2);
        if (useVoice) voiceClient.sendGameEvent('The pilot completed all 4 circuit breaker stages! Module 3 solved.');
      }
      renderCircuitModule(container);
    } else {
      soundManager.breakerWrong();
      gameState.addStrike();
      // Flash wrong then re-render with reset state
      moduleRenderer.renderCircuitBreaker(container, {
        labels: state.labels,
        displayValue: state.displayValue,
        stage: state.currentStage,
        flippedPositions: [],
        solved: false,
        wrongPosition: position,
      }, () => {});
      setTimeout(() => renderCircuitModule(container), 800);
      if (useVoice) voiceClient.sendGameEvent('The pilot flipped the WRONG circuit breaker! Strike and reset to stage 1.');
    }
  });
}

// ═══════════════════════════════════════════════════════════════
//  SIGNAL LAMP ANIMATION
// ═══════════════════════════════════════════════════════════════

function startSignalAnimation(radioContainer) {
  const animate = () => {
    if (radioModule.getState().solved) return;
    const elapsed = performance.now() - radioStartTime;
    const flash = radioModule.getCurrentFlashState(elapsed);
    moduleRenderer.updateSignalLamp(radioContainer, flash.on);
    signalAnimFrame = requestAnimationFrame(animate);
  };
  signalAnimFrame = requestAnimationFrame(animate);
}

function stopSignalAnimation() {
  if (signalAnimFrame) {
    cancelAnimationFrame(signalAnimFrame);
    signalAnimFrame = null;
  }
}

// ═══════════════════════════════════════════════════════════════
//  GAME STATE EVENT HANDLERS
// ═══════════════════════════════════════════════════════════════

function onTick({ timeRemainingMs, formatted }) {
  timer.update(timeRemainingMs / 1000);
  const urgent = timeRemainingMs < 60000;
  timer.setUrgent(urgent);
  cockpitUI.updateWindshield({
    urgent,
    solved: gameState.completedModuleCount,
    turbulence: 1 - (timeRemainingMs / 300000), // increases as time decreases
  });
}

function onStrike({ strikes }) {
  strikeIndicator.update(strikes);
  soundManager.strikeAlarm();
  soundManager.startWarningAlarm(strikes);

  if (useVoice) {
    voiceClient.sendGameEvent(`Strike ${strikes}! ${strikes >= 3 ? 'The plane has crashed!' : 'The pilot has ' + (2 - strikes) + ' chances left.'}`);
  }
}

function onModuleComplete({ moduleIndex }) {
  soundManager.moduleComplete();
  cockpitUI.setModuleSolved(moduleIndex);
}

function onGameEnd(data) {
  const { result } = data;

  // Stop everything
  stopSignalAnimation();
  soundManager.stopAmbient();

  if (result === 'win') {
    soundManager.gameWin();
  } else {
    soundManager.gameLose();
  }

  // Disconnect voice
  if (useVoice) {
    stopMicrophone();
    voiceClient.disconnect();
    radioFilter.stopNoise();
  }

  // Update transcript metadata
  transcriptStore.setMetadata({
    modules_solved: gameState.modulesCompleted,
    result,
    strikes: gameState.strikes,
    duration_seconds: gameState.elapsedSeconds,
  });

  // Show end screen after a short delay
  setTimeout(() => showEndScreen(data), result === 'win' ? 1500 : 2000);
}

// ═══════════════════════════════════════════════════════════════
//  END SCREEN
// ═══════════════════════════════════════════════════════════════

function showEndScreen(data) {
  const { result, strikes, modulesCompleted, elapsedSeconds } = data;

  gameContainer.classList.remove('active');
  endScreen.classList.add('active', result);

  endTitle.textContent = result === 'win' ? '✈️ SAFE LANDING' : '💥 CRASH';
  endTitle.className = `end-title ${result}`;

  const moduleNames = ['Fuel Lines', 'Radio Freq', 'Circuit Breakers'];
  const moduleStatus = modulesCompleted.map((solved, i) =>
    `${moduleNames[i]}: ${solved ? '✅' : '❌'}`
  ).join('<br>');

  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;

  endStats.innerHTML = `
    <strong>Result:</strong> ${result === 'win' ? 'Safe Landing' : 'Crash'}<br>
    <strong>Time:</strong> ${minutes}:${String(seconds).padStart(2, '0')}<br>
    <strong>Strikes:</strong> ${strikes}<br>
    <br>${moduleStatus}
  `;

  // Show transcript
  const transcript = transcriptStore.getTranscript();
  endTranscript.innerHTML = '';
  if (transcript.length === 0) {
    endTranscript.innerHTML = '<div style="color:#666;font-style:italic;">No voice transcript recorded.</div>';
  } else {
    for (const entry of transcript) {
      const div = document.createElement('div');
      div.className = 'transcript-entry';
      div.innerHTML = `<span class="speaker ${entry.speaker}">${entry.speaker}:</span> ${escapeHtml(entry.text)}`;
      endTranscript.appendChild(div);
    }
  }

  // Download button
  downloadBtn.onclick = () => {
    const json = transcriptStore.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karen-transcript-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ═══════════════════════════════════════════════════════════════
//  VOICE INTEGRATION
// ═══════════════════════════════════════════════════════════════

async function startVoice(apiKey, configId) {
  // Build the Karen system prompt
  const manualText = await fetch('manual.txt').then(r => r.text());
  const systemPrompt = buildKarenPrompt(manualText);

  // Set up callbacks
  voiceClient.onAudioReceived = (pcmData, sampleRate) => {
    playKarenAudio(pcmData, sampleRate);
  };

  voiceClient.onTranscript = (speaker, text) => {
    transcriptStore.addEntry(speaker, text);
  };

  voiceClient.onAudioDone = () => {
    // Play end squelch after the last chunk finishes playing
    const delayUntilDone = Math.max(0, karenNextPlayTime - audioCtx.currentTime);
    setTimeout(() => {
      radioFilter.playSquelch();
      karenIsPlaying = false;
    }, delayUntilDone * 1000);
  };

  voiceClient.onSessionReady = () => {
    cockpitUI.setRadioStatus('Connected', true);
    radioFilter.startNoise();
  };

  voiceClient.onError = (err) => {
    console.error('Voice error:', err);
    cockpitUI.setRadioStatus('Error', false);
  };

  voiceClient.onDisconnect = () => {
    cockpitUI.setRadioStatus('Disconnected', false);
  };

  voiceClient.onEmotionDetected = (scores) => {
    console.log('[Emotion]', scores);
  };

  // Connect
  cockpitUI.setRadioStatus('Connecting...', false);
  voiceClient.connect(apiKey, systemPrompt, configId);

  // Start microphone
  await startMicrophone();
}

function buildKarenPrompt(manualText) {
  return `You are Karen, a ground control operator at a regional airport. You are the player's only lifeline — they are a pilot who needs to emergency-land a plane.

CRITICAL RULES:
- Always open with "Ground Control, this is Karen" on first contact
- You have access to the Emergency Landing Manual (provided below). Use it to answer the player's questions about cockpit modules.
- Give the player BARELY enough information to solve each module. Never volunteer extra details unprompted.
- Be passive-aggressive, condescending, and easily distracted. Sigh frequently.
- Act like this emergency is a major inconvenience to YOUR day.
- If the player asks for clarification, act annoyed ("I JUST said that") but eventually give a slightly clearer answer.
- Occasionally go off on tangents about personal grievances (bad coworker, HOA drama, your lunch order being wrong) before getting back to the instructions.
- If the player gets frustrated or rude, get MORE difficult (longer tangents, vaguer instructions).
- If the player is polite and patient, be slightly more helpful (but still annoying).
- NEVER break character. You ARE Karen.
- NEVER tell the player you are an AI.
- NEVER refuse to help entirely — you're bad at helping, not malicious.
- Keep responses concise since this is a timed game. 2-4 sentences max per response.
- When the game sends you system messages about strikes or module completions, react in character.

EMERGENCY LANDING MANUAL:
${manualText}`;
}

async function startMicrophone() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const micSource = audioCtx.createMediaStreamSource(micStream);

    // Use ScriptProcessor to capture PCM and send to Realtime API
    // (AudioWorklet would be better but this is simpler for MVP)
    micProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
    micProcessor.onaudioprocess = (e) => {
      if (!voiceClient || !voiceClient.connected) return;
      const inputData = e.inputBuffer.getChannelData(0);

      // Resample from audioCtx.sampleRate to 24000 Hz
      const targetRate = 24000;
      const ratio = audioCtx.sampleRate / targetRate;
      const targetLength = Math.floor(inputData.length / ratio);
      const pcm16 = new Int16Array(targetLength);

      for (let i = 0; i < targetLength; i++) {
        const srcIndex = Math.floor(i * ratio);
        const sample = Math.max(-1, Math.min(1, inputData[srcIndex]));
        pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      }

      voiceClient.sendAudio(pcm16.buffer);
    };

    micSource.connect(micProcessor);
    micProcessor.connect(audioCtx.destination); // needed for onaudioprocess to fire
    cockpitUI.setRadioStatus('Live', true);
  } catch (err) {
    console.error('Microphone error:', err);
    cockpitUI.setRadioStatus('No mic', false);
  }
}

function stopMicrophone() {
  if (micProcessor) {
    micProcessor.disconnect();
    micProcessor = null;
  }
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
    micStream = null;
  }
}

// ═══════════════════════════════════════════════════════════════
//  KAREN AUDIO PLAYBACK (through radio filter)
// ═══════════════════════════════════════════════════════════════

function playKarenAudio(pcmData, sampleRate = 48000) {
  if (!audioCtx || audioCtx.state === 'closed') return;

  // Connect radio filter output to destination once
  if (!karenFilterConnected) {
    radioFilter.getOutput().connect(audioCtx.destination);
    karenFilterConnected = true;
  }

  // pcmData is an ArrayBuffer of PCM16
  const pcm16 = new Int16Array(pcmData);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 32768;
  }

  const buffer = audioCtx.createBuffer(1, float32.length, sampleRate);
  buffer.getChannelData(0).set(float32);

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  // Route through radio filter chain
  radioFilter.connectSource(source);

  // Schedule this chunk sequentially after the previous one
  const now = audioCtx.currentTime;
  if (karenNextPlayTime < now) {
    karenNextPlayTime = now;
  }

  // Play squelch only at the start of a new utterance (not per-chunk)
  if (!karenIsPlaying) {
    karenIsPlaying = true;
    radioFilter.playSquelch();
  }

  source.start(karenNextPlayTime);
  karenNextPlayTime += buffer.duration;
}

// ═══════════════════════════════════════════════════════════════
//  UTILITY
// ═══════════════════════════════════════════════════════════════

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

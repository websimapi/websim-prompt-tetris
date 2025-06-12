import { 
    showLoading, 
    hideLoading, 
    updateGameStats, 
    displayPrompt, 
    drawNextPiece, 
    showGameOver, 
    hideGameOver,
    addRewardToInventory 
} from './ui.js';
import { fetchNewPrompts, generateImage, generateRewardBlockFromBoard } from './api.js';
import { Tetris } from './tetris.js';

const PROMPT_BUFFER_SIZE = 10;
const TEXTURE_BUFFER_SIZE = 5;

let user = null;
let promptQueue = [];
let textureQueue = []; // will now store { prompt, author, texture }
let isFetchingPrompts = false;
let isGeneratingTextures = false;

let tetris;
let lastTime = 0;
let dropCounter = 0;
let dropInterval = 1000; // ms

async function fillPromptQueue() {
    if (isFetchingPrompts || promptQueue.length >= PROMPT_BUFFER_SIZE) return;
    isFetchingPrompts = true;
    try {
        const newPrompts = await fetchNewPrompts(user, PROMPT_BUFFER_SIZE);
        promptQueue.push(...newPrompts);
    } catch (e) {
        console.error("Failed to fetch prompts:", e);
    } finally {
        isFetchingPrompts = false;
    }
}

async function fillTextureQueue() {
    if (isGeneratingTextures || textureQueue.length >= TEXTURE_BUFFER_SIZE || promptQueue.length === 0) return;
    isGeneratingTextures = true;

    const promptsToProcess = [];
    while (textureQueue.length < TEXTURE_BUFFER_SIZE && promptQueue.length > 0) {
        promptsToProcess.push(promptQueue.shift());
    }

    if (promptsToProcess.length === 0) {
        isGeneratingTextures = false;
        return;
    }

    try {
        const imagePromises = promptsToProcess.map(item =>
            generateImage(item.prompt).then(url => {
                if (!url) return null;
                return new Promise((resolve) => {
                    const img = new Image();
                    img.onload = () => resolve({ ...item, texture: img });
                    img.onerror = () => resolve(null); // Resolve null if image fails to load
                    img.src = url;
                });
            })
        );
        
        const results = await Promise.all(imagePromises);
        const validTextures = results.filter(r => r !== null);
        textureQueue.push(...validTextures);
        
    } catch (e) {
        console.error("Failed to generate textures:", e);
    } finally {
        isGeneratingTextures = false;
        fillPromptQueue(); // Fetch more prompts as we use them
    }
}

function update(time = 0) {
    if (tetris.gameOver) {
        showGameOver(tetris.score);
        return;
    }

    const deltaTime = time - lastTime;
    lastTime = time;
    dropCounter += deltaTime;

    if (dropCounter > dropInterval) {
        playerDrop();
    }
    
    tetris.draw();
    requestAnimationFrame(update);
}

function getNextTexture() {
    if (textureQueue.length === 0) {
        console.warn("Texture queue empty, using fallback color.");
        fillTextureQueue();
        displayPrompt("Default", null, null);
        return { prompt: "Default", author: null, texture: null };
    }
    const item = textureQueue.shift();
    displayPrompt(item.prompt, item.author, item.texture);
    fillTextureQueue(); // Top up the queue
    return item;
}

function setupNewPiece() {
    if (tetris.gameOver) return;

    const { texture } = getNextTexture();
    const nextPieceInfo = tetris.spawnNewPiece(texture);

    if (tetris.gameOver) {
        update(); // to show final state before game over screen
        return;
    }
    
    // We need the *next* texture for the next piece display
    const nextTexture = textureQueue.length > 0 ? textureQueue[0].texture : null;
    drawNextPiece(nextPieceInfo, nextTexture);
}

function playerDrop() {
    const solidified = tetris.drop();
    if (solidified) {
        const linesCleared = tetris.clearLines();
        if (linesCleared > 0) {
            updateGameStats(tetris.score, tetris.lines);
            dropInterval = Math.max(200, 1000 - tetris.lines * 10);
            if (linesCleared === 4) { // A "Tetris" was cleared!
                handleTetrisReward();
            }
        }
        setupNewPiece();
    }
    dropCounter = 0;
}

async function handleTetrisReward() {
    showLoading("Crafting your unique block...");
    try {
        const boardImageDataUrl = tetris.getBoardAsImageDataUrl();
        if (boardImageDataUrl) {
            const rewardBlockImageUrl = await generateRewardBlockFromBoard(boardImageDataUrl);
            if (rewardBlockImageUrl) {
                addRewardToInventory(rewardBlockImageUrl);
            } else {
                console.warn("Could not generate a reward block image.");
            }
        }
    } catch (error) {
        console.error("Error in handleTetrisReward:", error);
    } finally {
        hideLoading();
    }
}

function handleKeyDown(event) {
    if (tetris.gameOver) return;
    
    switch(event.key) {
        case 'ArrowLeft':
        case 'a':
            tetris.move(-1);
            break;
        case 'ArrowRight':
        case 'd':
            tetris.move(1);
            break;

        case 'ArrowDown':
        case 's':
            playerDrop();
            break;

        case 'ArrowUp':
        case 'w':
            tetris.rotate();
            break;
        
        case ' ': // Spacebar for hard drop
            event.preventDefault();
            tetris.hardDrop();
            const linesCleared = tetris.clearLines();
            if (linesCleared > 0) {
                updateGameStats(tetris.score, tetris.lines);
                dropInterval = Math.max(200, 1000 - tetris.lines * 10);
                if (linesCleared === 4) { // A "Tetris" was cleared!
                    handleTetrisReward();
                }
            }
            setupNewPiece();
            dropCounter = 0;
            break;
    }
    tetris.draw(); // Draw immediately on input
}

async function startGame() {
    hideGameOver();
    showLoading("Loading textures...");
    
    tetris.reset();
    updateGameStats(tetris.score, tetris.lines);

    // Initial fill
    await fillPromptQueue();
    await fillTextureQueue();

    while (textureQueue.length < 2) {
        console.log("Waiting for initial textures...");
        await new Promise(res => setTimeout(res, 500));
        await fillTextureQueue();
         if (promptQueue.length === 0 && textureQueue.length < 2){
            console.log("Could not load prompts. Starting with default.");
            break;
        }
    }
    
    hideLoading();
    
    setupNewPiece();
    dropCounter = 0;
    lastTime = 0;
    dropInterval = 1000;
    update();
}

async function main() {
    const canvas = document.getElementById('tetris-canvas');
    tetris = new Tetris(canvas);

    try {
        showLoading("Getting user info...");
        user = await websim.getUser();
        if (user) {
            showLoading(`Hi @${user.username}! Personalizing your game...`);
        }
    } catch (e) {
        console.log("Could not get user, continuing as anonymous.");
    }
    
    document.addEventListener('keydown', handleKeyDown);
    document.getElementById('restart-button').addEventListener('click', startGame);

    startGame();
}

main();
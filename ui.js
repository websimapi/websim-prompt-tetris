const loadingIndicator = document.getElementById('loading');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const promptTextEl = document.getElementById('prompt-text');
const promptAuthorEl = document.getElementById('prompt-author');
const promptAuthorAvatarEl = document.getElementById('prompt-author-avatar');
const promptAuthorNameEl = document.getElementById('prompt-author-name');
const gameOverEl = document.getElementById('game-over');
const finalScoreEl = document.getElementById('final-score');
const nextPieceCanvas = document.getElementById('next-piece-canvas');
const nextPieceCtx = nextPieceCanvas.getContext('2d');

export function updateGameStats(score, lines) {
    scoreEl.textContent = score;
    linesEl.textContent = lines;
}

export function displayPrompt(prompt, author) {
    promptTextEl.textContent = prompt || '...';
    if (author && author.username) {
        promptAuthorAvatarEl.src = author.avatar_url;
        promptAuthorNameEl.textContent = `@${author.username}`;
        promptAuthorEl.classList.remove('hidden');
    } else {
        promptAuthorEl.classList.add('hidden');
    }
}

export function drawNextPiece(piece, texture) {
    nextPieceCtx.fillStyle = '#222';
    nextPieceCtx.fillRect(0, 0, nextPieceCanvas.width, nextPieceCanvas.height);

    if (!piece || !piece.matrix) return;

    const matrix = piece.matrix;
    const scale = 20; // smaller block size for the preview
    const xOffset = (nextPieceCanvas.width - matrix[0].length * scale) / 2;
    const yOffset = (nextPieceCanvas.height - matrix.length * scale) / 2;
    
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                 if (texture && texture.complete && texture.naturalWidth > 0) {
                    nextPieceCtx.drawImage(texture, xOffset + x * scale, yOffset + y * scale, scale, scale);
                } else {
                    nextPieceCtx.fillStyle = piece.color || 'cyan';
                    nextPieceCtx.fillRect(xOffset + x * scale, yOffset + y * scale, scale, scale);
                }
            }
        });
    });
}

export function showGameOver(score) {
    finalScoreEl.textContent = score;
    gameOverEl.classList.remove('hidden');
}

export function hideGameOver() {
    gameOverEl.classList.add('hidden');
}

export function showLoading(message) {
    const p = loadingIndicator.querySelector('p');
    if (p) p.textContent = message;
    loadingIndicator.classList.remove('hidden');
}

export function hideLoading() {
    loadingIndicator.classList.add('hidden');
}

export function showFinalError(message) {
    const p = loadingIndicator.querySelector('p');
    const spinner = loadingIndicator.querySelector('.spinner');
    if (p) p.textContent = message;
    if (spinner) spinner.style.display = 'none';
    loadingIndicator.classList.remove('hidden');
}
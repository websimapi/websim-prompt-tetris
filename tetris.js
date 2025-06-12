export const COLS = 10;
export const ROWS = 20;
export const BLOCK_SIZE = 30;

const PIECES = {
  'I': {
    matrix: [[0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0], [0, 1, 0, 0]],
    color: 'cyan'
  },
  'L': {
    matrix: [[0, 2, 0], [0, 2, 0], [0, 2, 2]],
    color: 'orange'
  },
  'J': {
    matrix: [[0, 3, 0], [0, 3, 0], [3, 3, 0]],
    color: 'blue'
  },
  'O': {
    matrix: [[4, 4], [4, 4]],
    color: 'yellow'
  },
  'S': {
    matrix: [[0, 5, 5], [5, 5, 0], [0, 0, 0]],
    color: 'green'
  },
  'T': {
    matrix: [[0, 6, 0], [6, 6, 6], [0, 0, 0]],
    color: 'purple'
  },
  'Z': {
    matrix: [[7, 7, 0], [0, 7, 7], [0, 0, 0]],
    color: 'red'
  },
};
const PIECE_NAMES = 'ILJOSZT';

export class Tetris {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.scale(BLOCK_SIZE, BLOCK_SIZE);
    
    this.board = this.createBoard();
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;

    this.player = {
      pos: { x: 0, y: 0 },
      matrix: null,
      texture: null,
      color: null,
    };
    
    this.nextPieceType = null;
  }

  createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  }

  reset() {
    this.board.forEach(row => row.fill(0));
    this.score = 0;
    this.lines = 0;
    this.gameOver = false;
    this.player.matrix = null;
    this.player.texture = null;
    this.nextPieceType = null;
  }

  getNextPieceType() {
    if (!this.nextPieceType) {
        this.nextPieceType = PIECE_NAMES[Math.floor(Math.random() * PIECE_NAMES.length)];
    }
    return this.nextPieceType;
  }

  spawnNewPiece(texture) {
    const type = this.getNextPieceType();
    this.nextPieceType = PIECE_NAMES[Math.floor(Math.random() * PIECE_NAMES.length)];
    
    const pieceInfo = PIECES[type];
    this.player.matrix = pieceInfo.matrix;
    this.player.color = pieceInfo.color;
    this.player.texture = texture;
    this.player.pos.y = 0;
    this.player.pos.x = (COLS / 2 | 0) - (this.player.matrix[0].length / 2 | 0);

    if (this.checkCollision()) {
      this.gameOver = true;
    }
    return {
        matrix: PIECES[this.nextPieceType].matrix,
        color: PIECES[this.nextPieceType].color
    };
  }
  
  drop() {
    this.player.pos.y++;
    if (this.checkCollision()) {
      this.player.pos.y--;
      this.solidify();
      return true; // Piece solidified
    }
    return false;
  }
  
  hardDrop() {
      while(!this.checkCollision()) {
          this.player.pos.y++;
      }
      this.player.pos.y--;
      this.solidify();
  }

  move(dir) {
    this.player.pos.x += dir;
    if (this.checkCollision()) {
      this.player.pos.x -= dir;
    }
  }

  rotate() {
    const originalMatrix = this.player.matrix;
    const rotated = originalMatrix[0].map((_, colIndex) =>
      originalMatrix.map(row => row[colIndex]).reverse()
    );
    this.player.matrix = rotated;

    let offset = 1;
    while (this.checkCollision()) {
      this.player.pos.x += offset;
      offset = -(offset + (offset > 0 ? 1 : -1));
      if (offset > this.player.matrix[0].length) {
        this.player.matrix = originalMatrix; // could not fit, rotate back
        this.player.pos.x -= (offset > 0 ? offset-1 : offset+1)
        return;
      }
    }
  }

  checkCollision() {
    const { matrix, pos } = this.player;
    for (let y = 0; y < matrix.length; y++) {
      for (let x = 0; x < matrix[y].length; x++) {
        if (matrix[y][x] !== 0 &&
            (this.board[y + pos.y] &&
             this.board[y + pos.y][x + pos.x]) !== 0) {
          return true;
        }
      }
    }
    return false;
  }

  solidify() {
    this.player.matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          if (this.board[y + this.player.pos.y] && this.board[y + this.player.pos.y][x + this.player.pos.x] !== undefined) {
             this.board[y + this.player.pos.y][x + this.player.pos.x] = this.player.texture || value;
          }
        }
      });
    });
  }

  getBoardAsImageDataUrl() {
    const snapshotBlockSize = 10; // Small size for each block in the snapshot
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = COLS * snapshotBlockSize;
    tempCanvas.height = ROWS * snapshotBlockSize;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.fillStyle = '#111'; // Background for empty cells
    tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);

    this.board.forEach((row, y) => {
        row.forEach((value, x) => {
            // value is an Image object (texture) if it's not 0
            if (value !== 0 && typeof value === 'object' && value.complete && value.naturalWidth > 0) {
                tempCtx.drawImage(value, x * snapshotBlockSize, y * snapshotBlockSize, snapshotBlockSize, snapshotBlockSize);
            }
        });
    });
    return tempCanvas.toDataURL('image/png');
  }

  clearLines() {
    let linesCleared = 0;
    outer: for (let y = this.board.length - 1; y >= 0; y--) {
      for (let x = 0; x < this.board[y].length; x++) {
        if (this.board[y][x] === 0) {
          continue outer;
        }
      }
      
      const row = this.board.splice(y, 1)[0].fill(0);
      this.board.unshift(row);
      y++; 
      linesCleared++;
    }
    
    if (linesCleared > 0) {
        const points = [0, 40, 100, 300, 1200];
        this.score += points[linesCleared] * (this.lines + 1); // Combo bonus
        this.lines += linesCleared;
    }
    return linesCleared;
  }

  draw() {
    this.ctx.fillStyle = '#222';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.drawMatrix(this.board, { x: 0, y: 0 });
    this.drawMatrix(this.player.matrix, this.player.pos, this.player.texture);
  }

  drawMatrix(matrix, offset, texture) {
    matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          const blockTexture = (typeof value === 'object' && value !== null) ? value : texture;
          if (blockTexture && blockTexture.complete && blockTexture.naturalWidth > 0) {
              this.ctx.drawImage(blockTexture, offset.x + x, offset.y + y, 1, 1);
          } else {
            const colors = [null, '#00f0f0', '#f0a000', '#0000f0', '#f0f000', '#00f000', '#a000f0', '#f00000'];
            this.ctx.fillStyle = typeof value === 'number' ? colors[value] : '#888';
            this.ctx.fillRect(offset.x + x, offset.y + y, 1, 1);
          }
        }
      });
    });
  }
}
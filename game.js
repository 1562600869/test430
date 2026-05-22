class GameOfLife {
    constructor() {
        this.cells = new Map();
        this.generation = 0;
        this.rule = {
            birth: [3],
            survival: [2, 3]
        };
        this.stateCount = 2;
        this.isRunning = false;
        this.speed = 10;
        this.lastGenTime = 0;
        this.genRate = 0;
        
        this.zoom = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.cellSize = 10;
        
        this.currentState = 1;
        this.symmetry = 'none';
        
        this.colors = [
            null,
            '#00d4ff',
            '#ff00aa',
            '#00ff88',
            '#ffff00',
            '#ff6600',
            '#8b5cf6',
            '#06b6d4'
        ];
    }

    getKey(x, y) {
        return (BigInt(x) << 32n) | BigInt(y >>> 0);
    }

    parseKey(key) {
        const k = BigInt(key);
        const x = Number(k >> 32n);
        let y = Number(k & 0xFFFFFFFFn);
        if (y >= 0x80000000) y -= 0x100000000;
        return [x, y];
    }

    getCell(x, y) {
        return this.cells.get(this.getKey(x, y)) || 0;
    }

    setCell(x, y, state) {
        const key = this.getKey(x, y);
        if (state === 0) {
            this.cells.delete(key);
        } else {
            this.cells.set(key, state);
        }
    }

    toggleCell(x, y, state = 1) {
        const key = this.getKey(x, y);
        if (this.cells.has(key)) {
            this.cells.delete(key);
        } else {
            this.cells.set(key, state);
        }
    }

    parseRule(ruleStr) {
        const match = ruleStr.match(/B([0-8]*)\/S([0-8]*)/i);
        if (match) {
            this.rule.birth = match[1].split('').map(Number);
            this.rule.survival = match[2].split('').map(Number);
            return true;
        }
        return false;
    }

    getRuleString() {
        return `B${this.rule.birth.join('')}/S${this.rule.survival.join('')}`;
    }

    countAliveNeighbors(x, y) {
        let count = 0;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                if (dx === 0 && dy === 0) continue;
                if (this.getCell(x + dx, y + dy) > 0) {
                    count++;
                }
            }
        }
        return count;
    }

    nextGeneration() {
        const newCells = new Map();
        const candidates = new Set();

        for (const [key] of this.cells) {
            const [x, y] = this.parseKey(key);
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    candidates.add(this.getKey(x + dx, y + dy));
                }
            }
        }

        for (const key of candidates) {
            const [x, y] = this.parseKey(key);
            const currentState = this.getCell(x, y);
            const neighbors = this.countAliveNeighbors(x, y);

            let newState = 0;
            if (currentState > 0) {
                if (this.rule.survival.includes(neighbors)) {
                    if (this.stateCount > 2) {
                        newState = Math.min(currentState + 1, this.stateCount - 1);
                    } else {
                        newState = 1;
                    }
                } else if (this.stateCount > 2 && currentState < this.stateCount - 1) {
                    newState = currentState + 1;
                }
            } else {
                if (this.rule.birth.includes(neighbors)) {
                    newState = 1;
                }
            }

            if (newState > 0) {
                newCells.set(key, newState);
            }
        }

        this.cells = newCells;
        this.generation++;
        
        const now = performance.now();
        if (this.lastGenTime > 0) {
            this.genRate = 1000 / (now - this.lastGenTime);
        }
        this.lastGenTime = now;
    }

    clear() {
        this.cells.clear();
        this.generation = 0;
        this.genRate = 0;
    }

    getSymmetricPositions(x, y, centerX, centerY) {
        const positions = [[x, y]];
        const cx = centerX || 0;
        const cy = centerY || 0;
        
        switch (this.symmetry) {
            case 'horizontal':
                positions.push([2 * cx - x - 1, y]);
                break;
            case 'vertical':
                positions.push([x, 2 * cy - y - 1]);
                break;
            case 'both':
                positions.push([2 * cx - x - 1, y]);
                positions.push([x, 2 * cy - y - 1]);
                positions.push([2 * cx - x - 1, 2 * cy - y - 1]);
                break;
            case 'rotate':
                const dx = x - cx;
                const dy = y - cy;
                positions.push([cx - dy - 1, cy + dx]);
                positions.push([cx - dx - 1, cy - dy - 1]);
                positions.push([cx + dy, cy - dx - 1]);
                break;
        }
        
        return positions;
    }

    drawWithSymmetry(x, y, state, centerX, centerY) {
        const positions = this.getSymmetricPositions(x, y, centerX, centerY);
        for (const [sx, sy] of positions) {
            this.setCell(sx, sy, state);
        }
    }

    placePattern(pattern, offsetX = 0, offsetY = 0, state = 1) {
        for (let y = 0; y < pattern.length; y++) {
            for (let x = 0; x < pattern[y].length; x++) {
                if (pattern[y][x] > 0) {
                    this.setCell(x + offsetX, y + offsetY, state);
                }
            }
        }
    }

    exportRLE() {
        if (this.cells.size === 0) return '#N Empty pattern\n';

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;
        
        for (const [key] of this.cells) {
            const [x, y] = this.parseKey(key);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
        }

        const width = maxX - minX + 1;
        const height = maxY - minY + 1;

        let rle = `#C Game of Life Pattern\n`;
        rle += `#C Generation: ${this.generation}\n`;
        rle += `x = ${width}, y = ${height}, rule = ${this.getRuleString()}\n`;

        let runLength = 0;
        let currentTag = 'b';
        let lineLength = 0;
        let firstLine = true;

        for (let y = minY; y <= maxY; y++) {
            if (!firstLine) {
                if (runLength > 0) {
                    const runStr = runLength > 1 ? runLength.toString() : '';
                    rle += runStr + currentTag;
                    lineLength += runStr.length + 1;
                    runLength = 0;
                    currentTag = 'b';
                }
                rle += '$';
                lineLength++;
            }
            firstLine = false;

            for (let x = minX; x <= maxX; x++) {
                const cell = this.getCell(x, y);
                const tag = cell > 0 ? 'o' : 'b';
                
                if (tag === currentTag) {
                    runLength++;
                } else {
                    if (runLength > 0) {
                        const runStr = runLength > 1 ? runLength.toString() : '';
                        if (lineLength + runStr.length + 1 > 70) {
                            rle += '\n';
                            lineLength = 0;
                        }
                        rle += runStr + currentTag;
                        lineLength += runStr.length + 1;
                    }
                    currentTag = tag;
                    runLength = 1;
                }
            }
        }

        if (runLength > 0) {
            const runStr = runLength > 1 ? runLength.toString() : '';
            rle += runStr + currentTag;
        }

        rle += '!\n';
        return rle;
    }

    importRLE(rleString) {
        const lines = rleString.split('\n');
        let patternStart = 0;
        let headerParsed = false;
        let width = 0, height = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (line.startsWith('#')) continue;
            if (line === '') continue;
            
            if (!headerParsed && line.startsWith('x')) {
                const match = line.match(/x\s*=\s*(\d+),\s*y\s*=\s*(\d+),\s*rule\s*=\s*([^\s]+)/i);
                if (match) {
                    width = parseInt(match[1]);
                    height = parseInt(match[2]);
                    this.parseRule(match[3]);
                }
                headerParsed = true;
                patternStart = i + 1;
                break;
            }
        }

        let pattern = '';
        for (let i = patternStart; i < lines.length; i++) {
            const line = lines[i].split('!')[0].trim();
            pattern += line;
        }

        this.clear();
        let x = 0, y = 0;
        let runCount = '';
        let startX = 0;

        const offsetX = -Math.floor(width / 2);
        const offsetY = -Math.floor(height / 2);

        for (const char of pattern) {
            if (char >= '0' && char <= '9') {
                runCount += char;
            } else if (char === '$') {
                const count = runCount === '' ? 1 : parseInt(runCount);
                y += count;
                x = startX;
                runCount = '';
            } else if (char === 'o' || char === 'b') {
                const count = runCount === '' ? 1 : parseInt(runCount);
                if (char === 'o') {
                    for (let i = 0; i < count; i++) {
                        this.setCell(x + offsetX + i, y + offsetY, 1);
                    }
                }
                x += count;
                runCount = '';
            }
        }
    }

    screenToWorld(screenX, screenY) {
        const scale = this.cellSize * this.zoom;
        return {
            x: Math.floor((screenX - this.offsetX) / scale),
            y: Math.floor((screenY - this.offsetY) / scale)
        };
    }

    worldToScreen(worldX, worldY) {
        const scale = this.cellSize * this.zoom;
        return {
            x: worldX * scale + this.offsetX,
            y: worldY * scale + this.offsetY
        };
    }

    getViewportBounds(canvasWidth, canvasHeight) {
        const topLeft = this.screenToWorld(0, 0);
        const bottomRight = this.screenToWorld(canvasWidth, canvasHeight);
        return {
            minX: topLeft.x - 1,
            maxX: bottomRight.x + 1,
            minY: topLeft.y - 1,
            maxY: bottomRight.y + 1
        };
    }
}

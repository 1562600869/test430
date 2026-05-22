class GameUI {
    constructor() {
        this.game = new GameOfLife();
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.animationId = null;
        this.lastUpdateTime = 0;
        
        this.isDrawing = false;
        this.isPanning = false;
        this.drawMode = 'draw';
        this.lastDrawPos = null;
        
        this.init();
    }

    init() {
        this.resizeCanvas();
        this.setupEventListeners();
        this.createStatePicker();
        this.createPatternGrid();
        this.render();
        this.updateStats();
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
        
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        if (this.game.offsetX === 0 && this.game.offsetY === 0) {
            this.game.offsetX = centerX;
            this.game.offsetY = centerY;
        }
    }

    setupEventListeners() {
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.render();
        });

        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', () => this.handleMouseUp());
        this.canvas.addEventListener('mouseleave', () => this.handleMouseUp());
        this.canvas.addEventListener('wheel', (e) => this.handleWheel(e));
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        document.getElementById('playBtn').addEventListener('click', () => this.togglePlay());
        document.getElementById('stepBtn').addEventListener('click', () => this.step());
        document.getElementById('clearBtn').addEventListener('click', () => this.clear());
        
        const speedSlider = document.getElementById('speedSlider');
        speedSlider.addEventListener('input', (e) => {
            this.game.speed = parseInt(e.target.value);
            document.getElementById('speedValue').textContent = `${this.game.speed} gen/s`;
        });

        const ruleInput = document.getElementById('ruleInput');
        ruleInput.addEventListener('input', (e) => {
            if (this.game.parseRule(e.target.value)) {
                ruleInput.style.borderColor = '#00d4ff';
            } else {
                ruleInput.style.borderColor = '#ff4466';
            }
        });

        document.getElementById('stateCount').addEventListener('change', (e) => {
            this.game.stateCount = parseInt(e.target.value);
            this.createStatePicker();
        });

        document.querySelectorAll('input[name="symmetry"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.game.symmetry = e.target.value;
            });
        });

        document.getElementById('importBtn').addEventListener('click', () => {
            document.getElementById('fileInput').click();
        });

        document.getElementById('exportBtn').addEventListener('click', () => this.exportRLE());
        document.getElementById('fileInput').addEventListener('change', (e) => this.importFile(e));
        document.getElementById('loadRleBtn').addEventListener('click', () => {
            const rle = document.getElementById('rleInput').value;
            if (rle.trim()) {
                this.game.importRLE(rle);
                this.render();
                this.updateStats();
            }
        });

        document.querySelectorAll('.category-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.filterPatterns(e.target.dataset.category);
            });
        });
    }

    createStatePicker() {
        const picker = document.getElementById('statePicker');
        picker.innerHTML = '';
        
        for (let i = 1; i < this.game.stateCount; i++) {
            const option = document.createElement('div');
            option.className = 'state-option';
            if (i === this.game.currentState) {
                option.classList.add('active');
            }
            option.style.backgroundColor = this.game.colors[i];
            option.style.color = this.game.colors[i];
            option.addEventListener('click', () => {
                this.game.currentState = i;
                document.querySelectorAll('.state-option').forEach(o => o.classList.remove('active'));
                option.classList.add('active');
            });
            picker.appendChild(option);
        }
    }

    createPatternGrid(category = 'all') {
        const grid = document.getElementById('patternGrid');
        grid.innerHTML = '';

        const filtered = category === 'all' 
            ? PATTERNS 
            : PATTERNS.filter(p => p.category === category);

        filtered.forEach(pattern => {
            const item = document.createElement('div');
            item.className = 'pattern-item';
            
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            canvas.width = 60;
            canvas.height = 40;
            
            const maxDim = Math.max(pattern.pattern[0].length, pattern.pattern.length);
            const cellSize = Math.floor(Math.min(60 / pattern.pattern[0].length, 40 / pattern.pattern.length));
            const offsetX = (60 - pattern.pattern[0].length * cellSize) / 2;
            const offsetY = (40 - pattern.pattern.length * cellSize) / 2;
            
            ctx.fillStyle = '#00d4ff';
            for (let y = 0; y < pattern.pattern.length; y++) {
                for (let x = 0; x < pattern.pattern[y].length; x++) {
                    if (pattern.pattern[y][x]) {
                        ctx.fillRect(
                            offsetX + x * cellSize,
                            offsetY + y * cellSize,
                            cellSize - 1,
                            cellSize - 1
                        );
                    }
                }
            }
            
            const name = document.createElement('span');
            name.textContent = pattern.name;
            
            item.appendChild(canvas);
            item.appendChild(name);
            
            item.addEventListener('click', () => {
                const center = this.game.screenToWorld(this.canvas.width / 2, this.canvas.height / 2);
                const offsetX = center.x - Math.floor(pattern.pattern[0].length / 2);
                const offsetY = center.y - Math.floor(pattern.pattern.length / 2);
                this.game.placePattern(pattern.pattern, offsetX, offsetY, this.game.currentState);
                this.render();
                this.updateStats();
            });
            
            grid.appendChild(item);
        });
    }

    filterPatterns(category) {
        this.createPatternGrid(category);
    }

    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (e.button === 1) {
            this.isPanning = true;
            this.canvas.style.cursor = 'grabbing';
        } else if (e.button === 0) {
            this.isDrawing = true;
            this.drawMode = 'draw';
            this.drawAtPosition(x, y);
        } else if (e.button === 2) {
            this.isDrawing = true;
            this.drawMode = 'erase';
            this.drawAtPosition(x, y);
        }

        this.lastDrawPos = { x, y };
    }

    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this.isPanning && this.lastDrawPos) {
            this.game.offsetX += x - this.lastDrawPos.x;
            this.game.offsetY += y - this.lastDrawPos.y;
            this.lastDrawPos = { x, y };
            this.render();
            this.updateCanvasInfo();
        } else if (this.isDrawing) {
            this.drawAtPosition(x, y);
        }
    }

    handleMouseUp() {
        this.isDrawing = false;
        this.isPanning = false;
        this.canvas.style.cursor = 'crosshair';
        this.lastDrawPos = null;
    }

    handleWheel(e) {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const newZoom = Math.max(0.1, Math.min(10, this.game.zoom * zoomFactor));

        const worldBefore = this.game.screenToWorld(mouseX, mouseY);
        this.game.zoom = newZoom;
        const worldAfter = this.game.screenToWorld(mouseX, mouseY);

        this.game.offsetX += (worldAfter.x - worldBefore.x) * this.game.cellSize * this.game.zoom;
        this.game.offsetY += (worldAfter.y - worldBefore.y) * this.game.cellSize * this.game.zoom;

        this.render();
        this.updateCanvasInfo();
    }

    drawAtPosition(screenX, screenY) {
        const { x, y } = this.game.screenToWorld(screenX, screenY);
        const center = this.game.screenToWorld(this.canvas.width / 2, this.canvas.height / 2);
        
        if (this.drawMode === 'draw') {
            this.game.drawWithSymmetry(x, y, this.game.currentState, center.x, center.y);
        } else {
            this.game.drawWithSymmetry(x, y, 0, center.x, center.y);
        }
        
        this.render();
        this.updateStats();
    }

    togglePlay() {
        this.game.isRunning = !this.game.isRunning;
        const btn = document.getElementById('playBtn');
        
        if (this.game.isRunning) {
            btn.textContent = '⏸ 暂停';
            btn.classList.add('primary');
            this.startLoop();
        } else {
            btn.textContent = '▶ 开始';
            btn.classList.remove('primary');
            this.stopLoop();
        }
    }

    startLoop() {
        const loop = (timestamp) => {
            if (!this.game.isRunning) return;

            const interval = 1000 / this.game.speed;
            if (timestamp - this.lastUpdateTime >= interval) {
                this.game.nextGeneration();
                this.render();
                this.updateStats();
                this.lastUpdateTime = timestamp;
            }

            this.animationId = requestAnimationFrame(loop);
        };
        
        this.animationId = requestAnimationFrame(loop);
    }

    stopLoop() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    step() {
        this.game.nextGeneration();
        this.render();
        this.updateStats();
    }

    clear() {
        this.game.clear();
        this.render();
        this.updateStats();
    }

    render() {
        const { width, height } = this.canvas;
        this.ctx.fillStyle = '#0a0a1a';
        this.ctx.fillRect(0, 0, width, height);

        const bounds = this.game.getViewportBounds(width, height);
        const scale = this.game.cellSize * this.game.zoom;

        if (scale >= 4) {
            this.ctx.strokeStyle = 'rgba(42, 42, 74, 0.5)';
            this.ctx.lineWidth = 0.5;
            
            const startX = Math.floor(bounds.minX);
            const startY = Math.floor(bounds.minY);
            const endX = Math.ceil(bounds.maxX);
            const endY = Math.ceil(bounds.maxY);

            for (let x = startX; x <= endX; x++) {
                const screenX = x * scale + this.game.offsetX;
                this.ctx.beginPath();
                this.ctx.moveTo(screenX, 0);
                this.ctx.lineTo(screenX, height);
                this.ctx.stroke();
            }

            for (let y = startY; y <= endY; y++) {
                const screenY = y * scale + this.game.offsetY;
                this.ctx.beginPath();
                this.ctx.moveTo(0, screenY);
                this.ctx.lineTo(width, screenY);
                this.ctx.stroke();
            }
        }

        for (const [key, state] of this.game.cells) {
            const [x, y] = this.game.parseKey(key);
            
            if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY) {
                const screenPos = this.game.worldToScreen(x, y);
                const color = this.game.colors[state] || this.game.colors[1];
                
                this.ctx.fillStyle = color;
                
                const size = Math.max(1, scale - 1);
                this.ctx.fillRect(
                    screenPos.x + (scale > 2 ? 1 : 0),
                    screenPos.y + (scale > 2 ? 1 : 0),
                    size,
                    size
                );

                if (scale >= 8) {
                    this.ctx.shadowColor = color;
                    this.ctx.shadowBlur = 10;
                    this.ctx.fillRect(
                        screenPos.x + 1,
                        screenPos.y + 1,
                        size,
                        size
                    );
                    this.ctx.shadowBlur = 0;
                }
            }
        }
    }

    updateStats() {
        document.getElementById('cellCount').textContent = this.game.cells.size;
        document.getElementById('genCount').textContent = this.game.generation;
        document.getElementById('genRate').textContent = this.game.genRate.toFixed(1) + '/s';
    }

    updateCanvasInfo() {
        document.getElementById('zoomInfo').textContent = `缩放: ${(this.game.zoom * 100).toFixed(0)}%`;
        const center = this.game.screenToWorld(this.canvas.width / 2, this.canvas.height / 2);
        document.getElementById('posInfo').textContent = `位置: (${center.x}, ${center.y})`;
    }

    exportRLE() {
        const rle = this.game.exportRLE();
        document.getElementById('rleInput').value = rle;
        
        const blob = new Blob([rle], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'pattern.rle';
        a.click();
        URL.revokeObjectURL(url);
    }

    importFile(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const content = event.target.result;
                document.getElementById('rleInput').value = content;
                this.game.importRLE(content);
                this.render();
                this.updateStats();
            };
            reader.readAsText(file);
        }
        e.target.value = '';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new GameUI();
});

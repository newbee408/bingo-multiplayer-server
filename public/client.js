const COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8',
    '#F7DC6F', '#BB8FCE', '#85C1E2', '#F8B500', '#FF1493',
    '#00CED1', '#FF69B4', '#32CD32', '#FF8C00', '#9370DB'
];

let ws = null;
let gameId = '';
let playerId = '';
let gameData = null;
let currentPlayerName = '';
let currentPlayerColor = '';
let usedColors = [];

// WebSocket连接
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('WebSocket 连接成功');
        updateConnectionStatus(true);
    };
    
    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        handleServerMessage(data);
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket 错误:', error);
        updateConnectionStatus(false);
    };
    
    ws.onclose = () => {
        console.log('WebSocket 连接关闭');
        updateConnectionStatus(false);
        
        // 尝试重新连接
        setTimeout(() => {
            if (document.getElementById('gameScreen').classList.contains('active')) {
                connectWebSocket();
            }
        }, 3000);
    };
}

// 更新连接状态
function updateConnectionStatus(connected) {
    const statusEl = document.getElementById('connectionStatus');
    if (connected) {
        statusEl.textContent = '✓ 已连接';
        statusEl.className = 'connection-status connected';
    } else {
        statusEl.textContent = '✗ 未连接 - 尝试重新连接...';
        statusEl.className = 'connection-status disconnected';
    }
}

// 处理服务器消息
function handleServerMessage(data) {
    console.log('收到消息:', data);
    
    switch (data.type) {
        case 'GAME_CREATED':
            gameId = data.gameId;
            playerId = data.playerId;
            gameData = data.gameData;
            enterGame();
            break;
            
        case 'GAME_JOINED':
            gameId = data.gameId;
            playerId = data.playerId;
            gameData = data.gameData;
            enterGame();
            break;
            
        case 'PLAYER_JOINED':
            gameData = data.gameData;
            updateBoard();
            updatePlayerList();
            showNotification(`${data.player.name} 加入了游戏`);
            break;
            
        case 'PROGRESS_UPDATED':
            gameData = data.gameData;
            updateBoard();
            updatePlayerList();
            
            // 如果是当前玩家，检查连线
            if (data.playerId === playerId) {
                checkForWin(data.lines);
            }
            break;
            
        case 'TASKS_UPDATED':
            gameData = data.gameData;
            initializeBoard();
            break;
            
        case 'PROGRESS_RESET':
            gameData = data.gameData;
            updateBoard();
            updatePlayerList();
            break;
            
        case 'GAME_EXISTS':
            usedColors = data.usedColors;
            updateColorPicker();
            break;
            
        case 'GAME_NOT_FOUND':
            usedColors = [];
            updateColorPicker();
            break;
            
        case 'ERROR':
            showError(data.message);
            document.getElementById('startBtn').disabled = false;
            break;
    }
}

// 初始化
function init() {
    connectWebSocket();
    initColorPicker();
    
    // 监听游戏ID输入
    document.getElementById('gameIdInput').addEventListener('input', (e) => {
        const inputGameId = e.target.value.trim();
        if (inputGameId && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
                type: 'CHECK_GAME',
                gameId: inputGameId
            }));
        } else {
            usedColors = [];
            updateColorPicker();
        }
    });
}

// 初始化颜色选择器
function initColorPicker() {
    const colorPicker = document.getElementById('colorPicker');
    colorPicker.innerHTML = '';
    
    COLORS.forEach(color => {
        const option = document.createElement('div');
        option.className = 'color-option';
        option.style.backgroundColor = color;
        option.dataset.color = color;
        option.onclick = () => selectColor(color, option);
        colorPicker.appendChild(option);
    });
}

// 更新颜色选择器
function updateColorPicker() {
    document.querySelectorAll('.color-option').forEach(option => {
        const color = option.dataset.color;
        if (usedColors.includes(color)) {
            option.classList.add('taken');
            option.onclick = null;
        } else {
            option.classList.remove('taken');
            option.onclick = () => selectColor(color, option);
        }
    });
}

// 选择颜色
function selectColor(color, element) {
    if (element.classList.contains('taken')) return;
    
    currentPlayerColor = color;
    document.querySelectorAll('.color-option').forEach(opt => {
        opt.classList.remove('selected');
    });
    element.classList.add('selected');
}

// 加入游戏
function joinGame() {
    const name = document.getElementById('playerNameInput').value.trim();
    const inputGameId = document.getElementById('gameIdInput').value.trim();
    
    if (!name) {
        showError('请输入你的名字！');
        return;
    }
    
    if (!currentPlayerColor) {
        showError('请选择一个颜色！');
        return;
    }
    
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        showError('未连接到服务器，请稍后重试');
        return;
    }
    
    currentPlayerName = name;
    document.getElementById('startBtn').disabled = true;
    
    if (inputGameId) {
        // 加入现有游戏
        ws.send(JSON.stringify({
            type: 'JOIN_GAME',
            gameId: inputGameId,
            playerName: name,
            playerColor: currentPlayerColor
        }));
    } else {
        // 创建新游戏
        ws.send(JSON.stringify({
            type: 'CREATE_GAME',
            playerName: name,
            playerColor: currentPlayerColor
        }));
    }
}

// 进入游戏
function enterGame() {
    document.getElementById('setupScreen').style.display = 'none';
    document.getElementById('gameScreen').classList.add('active');
    
    document.getElementById('currentPlayerName').textContent = currentPlayerName;
    document.getElementById('currentPlayerColorDot').style.backgroundColor = currentPlayerColor;
    document.getElementById('displayGameId').textContent = gameId;
    
    initializeBoard();
    updatePlayerList();
}

// 初始化棋盘
function initializeBoard() {
    const grid = document.getElementById('bingoGrid');
    grid.innerHTML = '';
    
    gameData.tasks.forEach((task, index) => {
        const cell = document.createElement('div');
        cell.className = 'bingo-cell';
        
        cell.innerHTML = `
            <div class="completion-markers" id="markers-${index}"></div>
            <div class="cell-task">${task}</div>
        `;
        
        cell.addEventListener('click', () => toggleCell(index));
        grid.appendChild(cell);
    });
    
    updateBoard();
}

// 切换格子状态
function toggleCell(index) {
    const currentPlayer = gameData.players.find(p => p.id === playerId);
    if (!currentPlayer) return;
    
    const newCompleted = !currentPlayer.completed[index];
    
    ws.send(JSON.stringify({
        type: 'UPDATE_PROGRESS',
        gameId: gameId,
        playerId: playerId,
        cellIndex: index,
        completed: newCompleted
    }));
}

// 更新棋盘显示
function updateBoard() {
    if (!gameData) return;
    
    gameData.tasks.forEach((task, index) => {
        const markersDiv = document.getElementById(`markers-${index}`);
        if (!markersDiv) return;
        
        markersDiv.innerHTML = '';
        
        gameData.players.forEach(player => {
            if (player.completed[index]) {
                const marker = document.createElement('div');
                marker.className = 'marker-dot';
                marker.style.backgroundColor = player.color;
                marker.title = player.name;
                markersDiv.appendChild(marker);
            }
        });
    });
}

// 更新玩家列表
function updatePlayerList() {
    if (!gameData) return;
    
    const playerList = document.getElementById('playerList');
    playerList.innerHTML = '';
    
    document.getElementById('playerCount').textContent = gameData.players.length;
    
    gameData.players.forEach(player => {
        const completedCount = player.completed.filter(c => c).length;
        const progress = Math.round((completedCount / 25) * 100);
        
        const playerItem = document.createElement('div');
        playerItem.className = 'player-item';
        if (player.id === playerId) {
            playerItem.classList.add('current-player');
        }
        
        playerItem.innerHTML = `
            <div class="player-item-color" style="background-color: ${player.color}"></div>
            <div class="player-item-info">
                <div class="player-item-name">${player.name}${player.id === playerId ? ' (你)' : ''}</div>
                <div class="player-item-progress">完成: ${completedCount}/25 | 连线: ${player.lines}</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${progress}%; background-color: ${player.color}"></div>
                </div>
            </div>
        `;
        
        playerList.appendChild(playerItem);
    });
}

// 检查胜利
function checkForWin(lines) {
    const currentPlayer = gameData.players.find(p => p.id === playerId);
    if (!currentPlayer) return;
    
    const prevLines = currentPlayer.lines;
    
    if (lines > prevLines) {
        const winMessage = document.getElementById('winMessage');
        winMessage.textContent = `🎉 恭喜！你完成了 ${lines} 条连线！🎉`;
        winMessage.classList.add('show');
        setTimeout(() => {
            winMessage.classList.remove('show');
        }, 3000);
    }
}

// 重置进度
function resetMyProgress() {
    if (!confirm('确定要重置你的进度吗？')) return;
    
    ws.send(JSON.stringify({
        type: 'RESET_PROGRESS',
        gameId: gameId,
        playerId: playerId
    }));
}

// 打开自定义任务弹窗
function openCustomize() {
    const modal = document.getElementById('customizeModal');
    const taskInputs = document.getElementById('taskInputs');
    taskInputs.innerHTML = '';
    
    gameData.tasks.forEach((task, index) => {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'task-input';
        input.value = task;
        input.placeholder = `任务 ${index + 1}`;
        taskInputs.appendChild(input);
    });
    
    modal.classList.add('show');
}

// 保存任务
function saveTasks() {
    const inputs = document.querySelectorAll('.task-input');
    const tasks = Array.from(inputs).map(input => input.value || '空任务');
    
    ws.send(JSON.stringify({
        type: 'UPDATE_TASKS',
        gameId: gameId,
        tasks: tasks
    }));
    
    document.getElementById('customizeModal').classList.remove('show');
}

// 显示错误
function showError(message) {
    const errorDiv = document.getElementById('setupError');
    errorDiv.innerHTML = `<div class="error-message">${message}</div>`;
    setTimeout(() => {
        errorDiv.innerHTML = '';
    }, 5000);
}

// 显示通知
function showNotification(message) {
    console.log('通知:', message);
}

// 关闭弹窗
document.getElementById('customizeModal').addEventListener('click', (e) => {
    if (e.target.id === 'customizeModal') {
        e.target.classList.remove('show');
    }
});

// 页面加载时初始化
window.addEventListener('load', init);

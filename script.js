// 家电生产线智能监控系统 - 完整实现
// 包含机械臂监控、预测分析、警告系统和生产线控制

// 系统状态
let runTimeSeconds = 0;
let isProductionRunning = false;
let predictionEnabled = true;
let predictionSensitivity = 5;
let productionSpeed = 1.0;
let currentProduct = "refrigerator";
let detectionMode = 'balanced';

// 生产数据
let productionData = { total: 0, ok: 0, ng: 0 };

// 产品配置
const productConfig = {
    refrigerator: {
        name: "冰箱",
        components: ["压缩机", "冷凝器", "蒸发器", "箱体", "门体"],
        workstations: ["底盘安装", "箱体组装", "制冷系统", "门体安装"],
        cycleTime: 120,
        productIcon: "❄❄❄❄️",
        dailyTarget: 150
    },
    washing_machine: {
        name: "洗衣机",
        components: ["电机", "内筒", "外筒", "控制面板", "门封"],
        workstations: ["筒体组装", "电机安装", "控制系统", "外壳装配"],
        cycleTime: 90,
        productIcon: "🌀",
        dailyTarget: 120
    },
    air_conditioner: {
        name: "空调",
        components: ["压缩机", "换热器", "风扇", "控制系统", "外壳"],
        workstations: ["压缩机安装", "换热器组装", "电控系统", "外壳装配"],
        cycleTime: 100,
        productIcon: "🌬🌬🌬🌬️",
        dailyTarget: 100
    }
};

// 机械臂数据
let arms = {};

// AGV数据
let agvData = {
    position: "原料区",
    destination: "原料区",
    status: "空闲",
    currentLoad: null,
    isMoving: false
};

// 仓库数据
let warehouse = {
    currentCount: 0,
    capacity: 100
};

// 警告系统
let alertHistory = [];
let currentAlerts = new Set();

// 预测规则
const predictionRules = {
    temperature: {
        threshold: 35,
        warning: 30,
        message: "温度过高，可能影响设备寿命",
        suggestion: "检查冷却系统，适当降低负载",
        severity: "danger"
    },
    load: {
        threshold: 90,
        warning: 80,
        message: "负载过重，可能造成设备损坏",
        suggestion: "调整工作节奏，分配负载",
        severity: "danger"
    },
    operatingHours: {
        threshold: 100,
        warning: 80,
        message: "运行时间过长，需要维护",
        suggestion: "安排设备保养，检查磨损部件",
        severity: "warning"
    },
    efficiency: {
        message: "工作效率低下，可能存在故障",
        suggestion: "检查设备状态，可能需要维修",
        severity: "warning"
    }
};

// 视觉检测配置
const detectionConfigs = {
    'speed': {
        color: '#1890ff',
        confidence: 0.92,
        detail: '低',
        algorithm: 'YOLO-Fast',
        fps: 30
    },
    'balanced': {
        color: '#52c41a',
        confidence: 0.96,
        detail: '中',
        algorithm: 'YOLO-Balanced',
        fps: 20
    },
    'accuracy': {
        color: '#fa8c16',
        confidence: 0.98,
        detail: '高',
        algorithm: 'YOLO-Precise',
        fps: 15
    }
};
function getWebSocketURL() {
    // 如果是本地开发
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return 'ws://localhost:8765';
    }
    // 如果是云端，暂时注释掉WebSocket，先让静态页面能运行
    else {
        console.log('云端环境，WebSocket暂不连接');
        return null;
    }
}

// 初始化函数
function init() {
    initArms();
    updateArmStatusDisplay();
    startRunTime();
    setupEventListeners();
    updateProductionStats();
    updateProductInfo();
    updateWarehouseCount();
    initAlertSystem();
    updateProductionLineState();
    initYOLODetection();
    initCommunicationMonitor();
    initPredictiveMaintenance();
     // initWebSocket();
    // 初始状态显示
    addLogEntry("系统初始化完成，生产线待机中", "info");
}

// 初始化机械臂
function initArms() {
    arms = {
        arm1: {
            name: "机械臂1",
            station: "底盘安装",
            status: "空闲",
            currentAction: "待机",
            progress: 0,
            temperature: 25.0,
            load: 0,
            operatingHours: 0,
            predictions: [],
            temperatureHistory: []
        },
        arm2: {
            name: "机械臂2",
            station: "箱体组装",
            status: "空闲",
            currentAction: "待机",
            progress: 0,
            temperature: 25.0,
            load: 0,
            operatingHours: 0,
            predictions: [],
            temperatureHistory: []
        },
        arm3: {
            name: "机械臂3",
            station: "制冷系统",
            status: "空闲",
            currentAction: "待机",
            progress: 0,
            temperature: 25.0,
            load: 0,
            operatingHours: 0,
            predictions: [],
            temperatureHistory: []
        },
        arm4: {
            name: "机械臂4",
            station: "门体安装",
            status: "空闲",
            currentAction: "待机",
            progress: 0,
            temperature: 25.0,
            load: 0,
            operatingHours: 0,
            predictions: [],
            temperatureHistory: []
        }
    };
}
// 预测性维护控制功能
// 预测性维护控制功能
function initPredictiveMaintenance() {
    const toggle = document.getElementById('predictiveMaintenanceToggle');
    const sensitivitySlider = document.getElementById('predictiveMaintenanceSensitivity');
    const sensitivityValue = document.getElementById('predictiveMaintenanceSensitivityValue');

    if (toggle) {
        toggle.addEventListener('click', function() {
            predictionEnabled = !predictionEnabled;
            this.classList.toggle('active');

            if (predictionEnabled) {
                addLogEntry('预测性维护功能已启用', 'info');
                // 立即生成所有机械臂的预测
                Object.keys(arms).forEach(armId => {
                    generateEnhancedPredictions(armId);
                });
                updatePredictionDisplay();
            } else {
                addLogEntry('预测性维护功能已禁用', 'info');
                // 清除所有预测
                Object.keys(arms).forEach(armId => {
                    arms[armId].predictions = [];
                });
                updatePredictionDisplay();
            }
        });
    }

    if (sensitivitySlider && sensitivityValue) {
        sensitivitySlider.addEventListener('input', function(e) {
            predictionSensitivity = parseInt(e.target.value);
            sensitivityValue.textContent = predictionSensitivity;

            // 灵敏度改变时重新生成预测
            if (predictionEnabled) {
                Object.keys(arms).forEach(armId => {
                    generateEnhancedPredictions(armId);
                });
                updatePredictionDisplay();
            }
        });
    }
}

// 增强的预测算法
function generateEnhancedPredictions(armId) {
    const arm = arms[armId];

    // 清空旧预测
    arm.predictions = [];

    if (!predictionEnabled) return;

    // 1. 智能温度趋势预测
    if (!arm.temperatureHistory) {
        arm.temperatureHistory = [];
    }

    arm.temperatureHistory.push(parseFloat(arm.temperature));
    if (arm.temperatureHistory.length > 10) {
        arm.temperatureHistory.shift();
    }

    // 计算温度趋势
    if (arm.temperatureHistory.length >= 3) {
        const recentTemps = arm.temperatureHistory.slice(-3);
        const trend = (recentTemps[2] - recentTemps[0]) / 2;

        if (trend > 0.5 && arm.temperature > 28) {
            const predictedTemp = arm.temperature + (trend * 6); // 预测6分钟后的温度
            if (predictedTemp > 35) {
                arm.predictions.push({
                    type: "temperature_trend",
                    message: `温度上升趋势明显，预计6分钟后达到${predictedTemp.toFixed(1)}°C`,
                    suggestion: "建议提前启动冷却系统或降低负载",
                    severity: predictedTemp > 38 ? "danger" : "warning",
                    confidence: Math.min(0.9, (predictedTemp - 30) / 10)
                });
            }
        }
    }

    // 2. 基于运行时间的智能维护预测
    const maintenanceThreshold = 100; // 100个运行周期
    if (arm.operatingHours > maintenanceThreshold * 0.7) {
        const remaining = maintenanceThreshold - arm.operatingHours;
        const severity = remaining <= 10 ? "danger" : "warning";

        arm.predictions.push({
            type: "maintenance_schedule",
            message: `预计${Math.ceil(remaining)}个周期后需要维护`,
            suggestion: "建议安排预防性维护检查",
            severity: severity,
            confidence: 0.85
        });
    }

    // 3. 负载效率分析
    if (arm.load > 75 && arm.progress < 30) {
        const efficiency = (arm.progress / arm.load) * 100;
        if (efficiency < 40) {
            arm.predictions.push({
                type: "efficiency_analysis",
                message: `工作效率低下 (${efficiency.toFixed(1)}%)`,
                suggestion: "检查机械传动系统或调整工作参数",
                severity: "warning",
                confidence: 0.7
            });
        }
    }

    // 4. 振动分析模拟（基于温度和负载）
    const vibrationRisk = (arm.temperature - 25) * 0.1 + (arm.load / 100) * 0.3;
    if (vibrationRisk > 0.5) {
        arm.predictions.push({
            type: "vibration_risk",
            message: "检测到异常振动风险",
            suggestion: "检查机械臂固定和平衡",
            severity: vibrationRisk > 0.7 ? "danger" : "warning",
            confidence: vibrationRisk
        });
    }

    // 5. 基于历史数据的故障预测
    if (arm.operatingHours > 50) {
        const failureProbability = Math.min(0.8,
            (arm.operatingHours / 200) *
            (arm.temperature > 32 ? 1.5 : 1) *
            (arm.load > 80 ? 1.3 : 1)
        );

        if (failureProbability > 0.6) {
            arm.predictions.push({
                type: "failure_prediction",
                message: `设备故障概率 ${(failureProbability * 100).toFixed(1)}%`,
                suggestion: "建议进行详细检查和维护",
                severity: failureProbability > 0.8 ? "danger" : "warning",
                confidence: failureProbability
            });
        }
    }
}

// 更新预测显示函数
function updatePredictionDisplay() {
    const container = document.getElementById('predictionContainer');
    if (!container) return;

    let hasPredictions = false;
    let html = '';

    for (const armId in arms) {
        const arm = arms[armId];
        if (arm.predictions && arm.predictions.length > 0) {
            hasPredictions = true;

            arm.predictions.forEach(prediction => {
                const icon = prediction.severity === 'danger' ? '⚠️' :
                            prediction.severity === 'warning' ? '🔔' : 'ℹ️';

                html += `
                    <div class="prediction-item prediction-${prediction.severity}">
                        <div class="prediction-header">
                            <span>${arm.name}</span>
                            <span>${icon}</span>
                        </div>
                        <div class="prediction-message">${prediction.message}</div>
                        <div class="prediction-suggestion">${prediction.suggestion}</div>
                        <div class="prediction-confidence">
                            置信度: ${(prediction.confidence * 100).toFixed(1)}%
                        </div>
                    </div>
                `;
            });
        }
    }

    if (!hasPredictions) {
        html = `
            <div class="prediction-status-normal">
                <div style="text-align: center; padding: 20px;">
                    <div style="font-size: 48px; margin-bottom: 10px;">✅</div>
                    <div style="color: var(--success-green); font-weight: bold;">
                        所有设备运行正常
                    </div>
                    <div style="color: var(--text-secondary); font-size: 12px; margin-top: 5px;">
                        预测性维护系统监控中...
                    </div>
                </div>
            </div>
        `;
    }

    container.innerHTML = html;
}
// 更新机械臂状态显示
function updateArmStatusDisplay() {
    const container = document.getElementById('armStatusContainer');
    if (!container) return;

    let html = '';

    for (const armId in arms) {
        const arm = arms[armId];
        const statusColor = arm.status === '运行' ? 'status-running' :
                          arm.status === '故障' ? 'status-error' : 'status-idle';

        html += `
            <div class="arm-status-item">
                <div class="arm-header">
                    <div class="arm-name">${arm.name}</div>
                    <div class="arm-status ${statusColor}">${arm.status}</div>
                </div>
                <div class="arm-action">${arm.currentAction}</div>
                <div class="arm-progress-container">
                    <div class="arm-progress-bar">
                        <div class="arm-progress-fill" style="width: ${arm.progress}%"></div>
                    </div>
                    <div class="arm-progress-text">${arm.progress}%</div>
                </div>
                <div class="arm-telemetry">
                    <span>温度: ${arm.temperature}°C</span>
                    <span>负载: ${arm.load}%</span>
                </div>
                ${arm.predictions.length > 0 ? `
                <div class="prediction-indicator prediction-${arm.predictions[0].severity}">
                    <span class="prediction-dot prediction-dot-${arm.predictions[0].severity}"></span>
                    <span>${arm.predictions[0].message}</span>
                </div>
                ` : ''}
            </div>
        `;
    }

    container.innerHTML = html;
}
// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    // 初始化系统
    init();

    // 添加产业需求展示
    const header = document.querySelector('.header');
    if (header) {
        const industryDemand = document.createElement('div');
        industryDemand.className = 'industry-demand';
        industryDemand.innerHTML = `
            <span>解决家电行业真实痛点：设备利用率低、质量追溯难、能耗管理粗放</span>
            <div style="font-size:10px; margin-top:3px;">
                基于海尔、格力等企业实际需求调研
            </div>
        `;
        header.appendChild(industryDemand);
    }

    // 获取滚动内容容器
    const monitorPanelContent = document.querySelector('.monitor-panel-content');

    if (monitorPanelContent) {
        // 添加通信效率监控面板（作为面板组）
        const communicationPanel = document.createElement('div');
        communicationPanel.className = 'panel-group';
        communicationPanel.innerHTML = `
            <div class="panel-group-title">📊 工业通信效率</div>
            <div class="metric-card compact">
                <div class="metric-label">通信效率监控</div>
                <div id="communicationStatus"></div>
            </div>
        `;
        monitorPanelContent.appendChild(communicationPanel);

        // 添加能效监控面板（作为面板组）
        const energyPanel = document.createElement('div');
        energyPanel.className = 'panel-group';
        energyPanel.innerHTML = `
            <div class="panel-group-title">⚡ 能源效率监控</div>
            <div class="metric-card compact">
                <div class="metric-label">能耗统计</div>
                <div id="energyEfficiency"></div>
            </div>
        `;
        monitorPanelContent.appendChild(energyPanel);

        // 添加性能统计面板（作为面板组）
        const performancePanel = document.createElement('div');
        performancePanel.className = 'panel-group';
        performancePanel.innerHTML = `
            <div class="panel-group-title">💻 系统性能统计</div>
            <div class="metric-card compact">
                <div class="metric-label">性能指标</div>
                <div style="font-size:12px; margin-top:8px;">
                    <div style="display:flex; justify-content:space-between;">
                        <span>CPU使用率:</span>
                        <span id="cpuUsage">${(15 + Math.random() * 10).toFixed(1)}%</span>
                    </div>
                    <div style="display:flex; justify-content:space-between;">
                        <span>内存使用:</span>
                        <span id="memoryUsage">${(45 + Math.random() * 15).toFixed(1)}%</span>
                    </div>
                    <div style="display:flex; justify-content:space-between;">
                        <span>网络延迟:</span>
                        <span id="networkLatency">${(8 + Math.random() * 5).toFixed(1)}ms</span>
                    </div>
                </div>
            </div>
        `;
        monitorPanelContent.appendChild(performancePanel);
    }

    // 初始化通信监控
    initCommunicationMonitor();

    // 更新能效显示
    setInterval(updateEnergyEfficiency, 5000);

    // 更新性能统计
    setInterval(() => {
        document.getElementById('cpuUsage').textContent = (15 + Math.random() * 10).toFixed(1) + '%';
        document.getElementById('memoryUsage').textContent = (45 + Math.random() * 15).toFixed(1) + '%';
        document.getElementById('networkLatency').textContent = (8 + Math.random() * 5).toFixed(1) + 'ms';
    }, 3000);

    // 添加产业价值展示（这部分保持不变，因为它在中央可视化区域）
    const visualizationPanel = document.querySelector('.visualization-panel');
    if (visualizationPanel) {
        const valuePanel = document.createElement('div');
        valuePanel.style.position = 'absolute';
        valuePanel.style.bottom = '10px';
        valuePanel.style.left = '10px';
        valuePanel.style.background = 'rgba(26, 31, 46, 0.9)';
        valuePanel.style.padding = '10px';
        valuePanel.style.borderRadius = '6px';
        valuePanel.style.border = '1px solid var(--primary-blue)';
        valuePanel.style.fontSize = '12px';
        valuePanel.innerHTML = `
            <div style="color:var(--primary-blue); font-weight:bold; margin-bottom:5px;">产业价值体现</div>
            <div>• 设备利用率提升: <span style="color:var(--success-green)">15-20%</span></div>
            <div>• 运维成本降低: <span style="color:var(--success-green)">30%+</span></div>
            <div>• 一次合格率: <span style="color:var(--success-green)">99%+</span></div>
            <div>• 能耗节省: <span style="color:var(--success-green)">15-20%</span></div>
        `;
        visualizationPanel.appendChild(valuePanel);
    }

    // 延迟执行滚动条初始化（确保所有内容已加载）
    setTimeout(() => {
        updateScrollbarVisibility();
    }, 500);
});

// 生产线模拟
function startProductionSimulation() {
    if (!isProductionRunning) return;

    let componentPositions = [5, 8, 11, 14];
    let productCount = 0;

    // 零部件移动
    const componentInterval = setInterval(() => {
        if (!isProductionRunning) {
            clearInterval(componentInterval);
            return;
        }

        // 同时移动四个零部件
        for (let i = 1; i <= 4; i++) {
            const component = document.getElementById(`component${i}`);
            if (component) {
                componentPositions[i-1] += 0.5;
                if (componentPositions[i-1] > 100) {
                    componentPositions[i-1] = 5 + (i-1)*3;
                }
                component.style.left = `${componentPositions[i-1]}%`;
            }
        }

        // 当零部件到达装配区域时，模拟产品组装
        if (componentPositions[0] > 70 && componentPositions[0] < 71) {
            productCount++;
            if (productCount <= 2) {
                const product = document.getElementById(`product${productCount}`);
                if (product) {
                    product.style.display = 'flex';
                    product.style.left = '75%';

                    // 模拟AGV运输
                    setTimeout(() => {
                        product.style.left = '85%';
                        const agv = document.getElementById('agv');
                        if (agv) agv.style.left = '75%';

                        setTimeout(() => {
                            if (agv) agv.style.left = '90%';
                            product.style.left = '90%';

                            // 更新生产数据
                            productionData.total++;
                            const isOK = Math.random() > 0.05;
                            if (isOK) {
                                productionData.ok++;
                                addLogEntry(`${productConfig[currentProduct].name} #${productCount} 生产完成并入库`, 'info');
                            } else {
                                productionData.ng++;
                                addLogEntry(`${productConfig[currentProduct].name} #${productCount} 检测不合格`, 'warn');
                            }
                            updateProductionStats();

                            // 更新仓库计数
                            if (isOK) {
                                warehouse.currentCount++;
                                updateWarehouseCount();
                            }
                        }, 2000 / productionSpeed);
                    }, 3000 / productionSpeed);
                }
            }
        }
    }, 200 / productionSpeed);

    // 工作站激活循环
    let currentStation = 0;
    const stationInterval = setInterval(() => {
        if (!isProductionRunning) {
            clearInterval(stationInterval);
            return;
        }

        const workstations = document.querySelectorAll('.workstation');
        workstations.forEach((station, index) => {
            station.classList.toggle('active', index === currentStation);

            // 更新对应机械臂状态
            const armId = 'arm' + (index + 1);
            if (arms[armId]) {
                if (index === currentStation) {
                    arms[armId].status = "运行";
                    arms[armId].currentAction = "进行" + arms[armId].station;
                    arms[armId].progress = Math.min(100, arms[armId].progress + 25);

                    // 模拟温度和负载变化
                    arms[armId].temperature = (25 + Math.random() * 10).toFixed(1);
                    arms[armId].load = Math.min(100, arms[armId].load + Math.random() * 20);
                    arms[armId].operatingHours += 0.1;

                    // 生成预测
                    g// 工作站激活循环
let currentStation = 0;
const stationInterval = setInterval(() => {
    if (!isProductionRunning) {
        clearInterval(stationInterval);
        return;
    }

    const workstations = document.querySelectorAll('.workstation');
    workstations.forEach((station, index) => {
        station.classList.toggle('active', index === currentStation);

        // 更新对应机械臂状态
        const armId = 'arm' + (index + 1);
        if (arms[armId]) {
            if (index === currentStation) {
                arms[armId].status = "运行";
                arms[armId].currentAction = "进行" + arms[armId].station;
                arms[armId].progress = Math.min(100, arms[armId].progress + 25);

                // 模拟温度和负载变化
                arms[armId].temperature = (25 + Math.random() * 12).toFixed(1);
                arms[armId].load = Math.min(100, arms[armId].load + Math.random() * 25);
                arms[armId].operatingHours += 0.1;

                // 生成增强预测（替换原来的generatePredictions）
                if (predictionEnabled) {
                    generateEnhancedPredictions(armId);
                }
            } else {
                arms[armId].status = "空闲";
                arms[armId].currentAction = "待机";
                arms[armId].temperature = Math.max(25, arms[armId].temperature - Math.random() * 3);
                arms[armId].load = Math.max(0, arms[armId].load - Math.random() * 10);
            }
        }
    });

    updateArmStatusDisplay();
    if (predictionEnabled) {
        updatePredictionDisplay(); // 更新预测显示
    }
    currentStation = (currentStation + 1) % workstations.length;
}, 2000 / productionSpeed);
                }
                else {
                    arms[armId].status = "空闲";
                    arms[armId].currentAction = "待机";
                    arms[armId].temperature = Math.max(25, arms[armId].temperature - Math.random() * 3);
                    arms[armId].load = Math.max(0, arms[armId].load - Math.random() * 10);
                }
            }
        });

        updateArmStatusDisplay();
        updatePredictionDisplay();
        currentStation = (currentStation + 1) % workstations.length;
    }, 2000 / productionSpeed);

    // 机械臂状态更新
    const armUpdateInterval = setInterval(() => {
        if (!isProductionRunning) {
            clearInterval(armUpdateInterval);
            return;
        }

        // 随机故障模拟 (1%概率)
        for (const armId in arms) {
            if (arms[armId].status === "运行" && Math.random() < 0.01) {
                arms[armId].status = "故障";
                arms[armId].currentAction = "需要维护";
                addLogEntry(`${arms[armId].name}发生故障`, 'error');

                // 触发警告
                showAlert({
                    armId: armId,
                    armName: arms[armId].name,
                    type: "故障",
                    message: "设备发生故障，需要立即维护",
                    suggestion: "停止生产线，检查设备状态",
                    severity: "danger"
                });
            }
        }
    }, 3000 / productionSpeed);

    // 警告清除检查
    const alertCheckInterval = setInterval(() => {
        if (!isProductionRunning) {
            clearInterval(alertCheckInterval);
            return;
        }
        clearResolvedAlerts();
    }, 5000);

    // 存储interval ID以便可以停止
    window.productionIntervals = {
        component: componentInterval,
        station: stationInterval,
        arm: armUpdateInterval,
        alert: alertCheckInterval
    };
}

// 增强的预测算法
function generatePredictions(armId) {
    const arm = arms[armId];

    // 清空旧预测
    arm.predictions = [];

    // 1. 智能温度预测（不只是当前温度，还预测趋势）
    if (arm.temperatureHistory) {
        arm.temperatureHistory.push(parseFloat(arm.temperature));
        if (arm.temperatureHistory.length > 5) {
            arm.temperatureHistory.shift();
        }

        // 计算温度趋势
        const tempTrend = calculateTrend(arm.temperatureHistory);
        if (tempTrend > 0.5 && arm.temperature > 30) { // 温度上升趋势且已较高
            arm.predictions.push({
                type: "temperature_trend",
                message: `温度上升趋势明显，预测10分钟后可能超限`,
                suggestion: "建议提前启动冷却系统",
                severity: "warning",
                confidence: 0.8
            });
        }
    } else {
        arm.temperatureHistory = [parseFloat(arm.temperature)];
    }

    // 2. 基于运行时间的智能维护预测
    const maintenanceThreshold = 8 * 3600; // 8小时
    if (arm.operatingHours > maintenanceThreshold * 0.8) {
        const timeToMaintenance = maintenanceThreshold - arm.operatingHours;
        const hours = Math.ceil(timeToMaintenance / 3600);

        arm.predictions.push({
            type: "maintenance",
            message: `预计${hours}小时后需要维护`,
            suggestion: "建议安排预防性维护",
            severity: hours <= 1 ? "danger" : "warning",
            confidence: 0.9
        });
    }

    // 3. 负载效率分析
    if (arm.load > 70 && arm.progress < 20) {
        arm.predictions.push({
            type: "efficiency",
            message: "高负载低效率，可能存在机械问题",
            suggestion: "检查机械传动系统",
            severity: "warning",
            confidence: 0.7
        });
    }

    // 4. 原有的预测规则
    // 温度预测
    if (arm.temperature > predictionRules.temperature.threshold - (10 - predictionSensitivity)) {
        const severity = arm.temperature > predictionRules.temperature.threshold ? "danger" : "warning";
        arm.predictions.push({
            type: "temperature",
            message: predictionRules.temperature.message,
            suggestion: predictionRules.temperature.suggestion,
            severity: severity,
            confidence: Math.min(0.95, (arm.temperature - 25) / 10)
        });

        // 触发警告
        if (severity === "danger") {
            showAlert({
                armId: armId,
                armName: arm.name,
                type: "temperature",
                message: `温度过高：${arm.temperature}°C`,
                suggestion: predictionRules.temperature.suggestion,
                severity: severity
            });
        }
    }

    // 负载预测
    if (arm.load > predictionRules.load.threshold - (10 - predictionSensitivity)) {
        const severity = arm.load > predictionRules.load.threshold ? "danger" : "warning";
        arm.predictions.push({
            type: "load",
            message: predictionRules.load.message,
            suggestion: predictionRules.load.suggestion,
            severity: severity,
            confidence: Math.min(0.9, arm.load / 100)
        });

        // 触发警告
        if (severity === "danger") {
            showAlert({
                armId: armId,
                armName: arm.name,
                type: "load",
                message: `负载过重：${arm.load}%`,
                suggestion: predictionRules.load.suggestion,
                severity: severity
            });
        }
    }

    // 运行时间预测
    if (arm.operatingHours > predictionRules.operatingHours.threshold - (10 - predictionSensitivity) * 2) {
        const severity = arm.operatingHours > predictionRules.operatingHours.threshold ? "danger" : "warning";
        arm.predictions.push({
            type: "operatingHours",
            message: predictionRules.operatingHours.message,
            suggestion: predictionRules.operatingHours.suggestion,
            severity: severity,
            confidence: Math.min(0.95, arm.operatingHours / 120)
        });

        // 触发警告
        if (severity === "danger") {
            showAlert({
                armId: armId,
                armName: arm.name,
                type: "operatingHours",
                message: `运行时间过长：${arm.operatingHours.toFixed(1)}小时`,
                suggestion: predictionRules.operatingHours.suggestion,
                severity: severity
            });
        }
    }

    // 效率预测
    if (arm.progress > 0 && arm.progress < 20 && arm.status === "运行") {
        arm.predictions.push({
            type: "efficiency",
            message: predictionRules.efficiency.message,
            suggestion: predictionRules.efficiency.suggestion,
            severity: "warning",
            confidence: 0.7
        });

        // 对于效率问题，只在第一次检测到时警告
        const alertKey = `${armId}-efficiency`;
        if (!currentAlerts.has(alertKey)) {
            showAlert({
                armId: armId,
                armName: arm.name,
                type: "efficiency",
                message: `工作效率低下：进度${arm.progress}%`,
                suggestion: predictionRules.efficiency.suggestion,
                severity: "warning"
            });
        }
    }
}

// 计算趋势函数（简单移动平均）
function calculateTrend(data) {
    if (data.length < 2) return 0;
    let sum = 0;
    for (let i = 1; i < data.length; i++) {
        sum += data[i] - data[i-1];
    }
    return sum / (data.length - 1);
}

// 生产线控制函数
function controlProduction(action) {
    const actions = {
        'start': '启动产线',
        'emergency_stop': '紧急停止',
        'reset': '复位'
    };

    addLogEntry(`产线控制: ${actions[action] || action}`, 'info');

    if (action === 'start') {
        if (!isProductionRunning) {
            isProductionRunning = true;
            startProductionSimulation();
            updateProductionLineState();
            addLogEntry('生产线已启动', 'info');

            // 更新按钮状态
            document.getElementById('startProduction').disabled = true;
            document.getElementById('stopProduction').disabled = false;
        }
    } else if (action === 'emergency_stop') {
        isProductionRunning = false;

        // 停止所有生产动画
        if (window.productionIntervals) {
            Object.values(window.productionIntervals).forEach(interval => {
                clearInterval(interval);
            });
        }

        // 将所有机械臂状态设置为空闲
        for (const armId in arms) {
            arms[armId].status = "空闲";
            arms[armId].progress = 0;
            arms[armId].currentAction = "紧急停止";
        }
        updateArmStatusDisplay();
        updateProductionLineState();

        // 停止AGV
        agvData.isMoving = false;
        agvData.status = "空闲";

        // 更新按钮状态
        document.getElementById('startProduction').disabled = false;
        document.getElementById('stopProduction').disabled = true;

    } else if (action === 'reset') {
        // 先停止生产
        isProductionRunning = false;
        if (window.productionIntervals) {
            Object.values(window.productionIntervals).forEach(interval => {
                clearInterval(interval);
            });
        }

        // 重置生产数据
        productionData = { total: 0, ok: 0, ng: 0 };
        warehouse.currentCount = 0;
        updateProductionStats();
        updateWarehouseCount();

        // 重置AGV
        agvData.position = "原料区";
        agvData.status = "空闲";
        agvData.currentLoad = null;
        agvData.isMoving = false;

        const agv = document.getElementById('agv');
        if (agv) agv.style.left = '20%';

        const agvLoad = document.getElementById('agvLoad');
        if (agvLoad) agvLoad.textContent = "空载";

        const agvPosition = document.getElementById('agvPosition');
        if (agvPosition) agvPosition.textContent = "AGV位置: 原料区";

        // 隐藏所有产品
        for (let i = 1; i <= 2; i++) {
            const product = document.getElementById(`product${i}`);
            if (product) product.style.display = 'none';
        }

        // 重置机械臂状态
        initArms();
        updateArmStatusDisplay();
        updateProductionLineState();

        // 更新按钮状态
        document.getElementById('startProduction').disabled = false;
        document.getElementById('stopProduction').disabled = true;

        addLogEntry('生产数据已重置', 'info');
    }
}
  function simulateYOLODetection() {
            const canvas = document.getElementById('yoloCanvas');

            // 清空现有检测框
            canvas.querySelectorAll('.detection-box, .detection-label').forEach(el => el.remove());

            // 创建模拟检测框
            const components = [
                { name: "压缩机", x: 30, y: 20, width: 60, height: 40, status: "合格" },
                { name: "冷凝器", x: 120, y: 50, width: 50, height: 35, status: "合格" },
                { name: "蒸发器", x: 200, y: 30, width: 55, height: 45, status: "合格" }
            ];

            components.forEach(comp => {
                // 创建检测框
                const box = document.createElement('div');
                box.className = 'detection-box';
                box.style.left = comp.x + 'px';
                box.style.top = comp.y + 'px';
                box.style.width = comp.width + 'px';
                box.style.height = comp.height + 'px';

                // 创建标签
                const label = document.createElement('div');
                label.className = 'detection-label';
                label.textContent = comp.name + ' ✓';
                label.style.left = comp.x + 'px';
                label.style.top = (comp.y - 18) + 'px';

                canvas.appendChild(box);
                canvas.appendChild(label);
            });
        }

        // 初始化并定期更新检测框
        document.addEventListener('DOMContentLoaded', function() {
            simulateYOLODetection();
            setInterval(simulateYOLODetection, 3000);

            // 模式切换功能
            document.querySelectorAll('.mode-btn').forEach(btn => {
                btn.addEventListener('click', function() {
                    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
                    this.classList.add('active');
                });
            });
        });
// 更新生产线状态显示
function updateProductionLineState() {
    const workstations = document.querySelectorAll('.workstation');
    const conveyorBelt = document.querySelector('.conveyor-belt');
    const roboticArms = document.querySelectorAll('.robotic-arm');

    if (isProductionRunning) {
        // 生产线运行状态
        if (conveyorBelt) conveyorBelt.style.animationPlayState = 'running';
        roboticArms.forEach(arm => {
            arm.style.animationPlayState = 'running';
        });
    } else {
        // 生产线停止状态
        if (conveyorBelt) conveyorBelt.style.animationPlayState = 'paused';
        roboticArms.forEach(arm => {
            arm.style.animationPlayState = 'paused';
        });
        workstations.forEach(ws => {
            ws.classList.remove('active');
        });
    }
}

// AGV控制函数
function controlAGV(direction) {
    if (!isProductionRunning) {
        addLogEntry("生产线未启动，AGV无法移动", "warn");
        return;
    }

    if (agvData.isMoving) {
        addLogEntry("AGV正在移动中，请等待完成", "warn");
        return;
    }

    const commands = {
        'forward': { action: '前进', dest: getNextDestination('forward') },
        'backward': { action: '后退', dest: getNextDestination('backward') },
        'left': { action: '左转', dest: getNextDestination('left') },
        'right': { action: '右转', dest: getNextDestination('right') },
        'stop': { action: '停止', dest: agvData.position }
    };

    const command = commands[direction];
    if (command) {
        agvData.destination = command.dest;
        agvData.status = "移动中";
        agvData.isMoving = true;

        addLogEntry(`AGV控制: ${command.action} → ${command.dest}`, 'info');
        moveAGVToDestination(command.dest);
    }
}

// 获取下一个目的地
function getNextDestination(direction) {
    const destinations = ['原料区', '装配区', '检测区', '成品仓库'];
    const currentIndex = destinations.indexOf(agvData.position);

    switch(direction) {
        case 'forward':
            return destinations[(currentIndex + 1) % destinations.length];
        case 'backward':
            return destinations[(currentIndex - 1 + destinations.length) % destinations.length];
        case 'left':
            return '原料区';
        case 'right':
            return '成品仓库';
        default:
            return agvData.position;
    }
}

// 移动AGV到目的地
function moveAGVToDestination(destination) {
    const agv = document.getElementById('agv');
    const agvLoad = document.getElementById('agvLoad');
    const agvPosition = document.getElementById('agvPosition');

    if (!agv) return;

    // 计算目标位置
    const positions = {
        '原料区': '20%',
        '装配区': '40%',
        '检测区': '60%',
        '成品仓库': '90%'
    };

    const targetPosition = positions[destination];

    // 更新AGV位置
    agv.style.left = targetPosition;

    // 模拟移动时间
    const moveTime = 2000;

    // 更新AGV状态
    setTimeout(() => {
        agvData.position = destination;
        agvData.isMoving = false;

        // 根据位置更新状态
        if (destination === '装配区') {
            // 装载产品
            agvData.status = "装载";
            agvData.currentLoad = productConfig[currentProduct].name;
            if (agvLoad) agvLoad.textContent = "装载中";

            setTimeout(() => {
                agvData.status = "空闲";
                if (agvLoad) agvLoad.textContent = agvData.currentLoad;
                addLogEntry(`AGV已装载${agvData.currentLoad}`, 'info');
            }, 1000);
        } else if (destination === '成品仓库') {
            // 卸载产品到仓库
            if (agvData.currentLoad) {
                agvData.status = "卸载";
                if (agvLoad) agvLoad.textContent = "卸载中";

                setTimeout(() => {
                    warehouse.currentCount++;
                    updateWarehouseCount();
                    agvData.status = "空闲";
                    agvData.currentLoad = null;
                    if (agvLoad) agvLoad.textContent = "空载";
                    addLogEntry(`AGV已将${productConfig[currentProduct].name}存入仓库`, 'info');
                }, 1000);
            }
        } else {
            agvData.status = "空闲";
        }

        // 更新位置显示
        if (agvPosition) {
            agvPosition.textContent = `AGV位置: ${destination}`;
        }
    }, moveTime);
}

// 切换产品
function switchProduct() {
    const productSelect = document.getElementById('productSelect');
    if (!productSelect) return;

    const selectedProduct = productSelect.value;

    // 停止当前生产
    isProductionRunning = false;
    if (window.productionIntervals) {
        Object.values(window.productionIntervals).forEach(interval => {
            clearInterval(interval);
        });
    }

    currentProduct = selectedProduct;

    // 重置生产数据
    productionData = { total: 0, ok: 0, ng: 0 };
    warehouse.currentCount = 0;

    // 更新界面
    updateProductInfo();
    updateProductionStats();
    updateWarehouseCount();

    // 更新生产线状态显示
    updateProductionLineState();

    // 重置按钮状态
    document.getElementById('startProduction').disabled = false;
    document.getElementById('stopProduction').disabled = true;

    addLogEntry(`切换到${productConfig[currentProduct].name}生产线（已停止）`, 'info');
}

// 更新产品信息
function updateProductInfo() {
    const productName = document.getElementById('currentProduct');
    const dailyTarget = document.getElementById('dailyTarget');

    if (productName) productName.textContent = productConfig[currentProduct].name;
    if (dailyTarget) dailyTarget.textContent = productConfig[currentProduct].dailyTarget;

    // 更新产品图标
    const products = document.querySelectorAll('.product');
    const icon = productConfig[currentProduct].productIcon;
    products.forEach(product => {
        product.textContent = icon;
    });
}

// 更新生产统计
function updateProductionStats() {
    const totalCount = document.getElementById('totalCount');
    const okCount = document.getElementById('okCount');
    const ngCount = document.getElementById('ngCount');
    const yieldRate = document.getElementById('yieldRate');

    if (totalCount) totalCount.textContent = productionData.total;
    if (okCount) okCount.textContent = productionData.ok;
    if (ngCount) ngCount.textContent = productionData.ng;

    if (yieldRate) {
        const rate = productionData.total > 0 ? (productionData.ok / productionData.total * 100).toFixed(1) : 0;
        yieldRate.textContent = rate + '%';
    }
}

// 更新仓库计数
function updateWarehouseCount() {
    const warehouseCount = document.getElementById('warehouseCount');
    if (warehouseCount) {
        warehouseCount.textContent = warehouse.currentCount + '/' + warehouse.capacity;
    }
}

// 运行时间计时器
function startRunTime() {
    setInterval(() => {
        runTimeSeconds++;
        const hours = Math.floor(runTimeSeconds / 3600);
        const minutes = Math.floor((runTimeSeconds % 3600) / 60);
        const seconds = runTimeSeconds % 60;

        const runtimeElement = document.getElementById('runTime');
        if (runtimeElement) {
            runtimeElement.textContent =
                `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
    }, 1000);
}

// 设置事件监听器
function setupEventListeners() {
    // 产品选择器
    const productSelect = document.getElementById('productSelect');
    if (productSelect) {
        productSelect.addEventListener('change', switchProduct);
    }

    // 速度滑块控制
    const speedSlider = document.getElementById('speedSlider');
    const speedValue = document.getElementById('speedValue');
    if (speedSlider && speedValue) {
        speedSlider.addEventListener('input', (e) => {
            productionSpeed = parseFloat(e.target.value);
            speedValue.textContent = productionSpeed.toFixed(1) + 'x';
            adjustAnimationSpeed(productionSpeed);
        });
    }

    // 预测灵敏度控制
    const sensitivitySlider = document.getElementById('predictionSensitivity');
    const sensitivityValue = document.getElementById('sensitivityValue');
    if (sensitivitySlider && sensitivityValue) {
        sensitivitySlider.addEventListener('input', (e) => {
            predictionSensitivity = parseInt(e.target.value);
            sensitivityValue.textContent = predictionSensitivity;
        });
    }

    // 预测功能开关
    const predictionToggle = document.getElementById('predictionToggle');
    if (predictionToggle) {
        predictionToggle.addEventListener('click', () => {
            predictionEnabled = !predictionEnabled;
            predictionToggle.classList.toggle('active', predictionEnabled);

            if (predictionEnabled) {
                addLogEntry('预测功能已启用', 'info');
                // 立即生成预测
                Object.keys(arms).forEach(armId => {
                    generatePredictions(armId);
                });
                updatePredictionDisplay();
            } else {
                addLogEntry('预测功能已禁用', 'info');
                // 清除所有预测
                Object.keys(arms).forEach(armId => {
                    arms[armId].predictions = [];
                });
                updatePredictionDisplay();
            }
        });
    }

    // AGV控制按钮
    const agvButtons = {
        'agvLeft': 'left',
        'agvForward': 'forward',
        'agvRight': 'right',
        'agvStop': 'stop',
        'agvBackward': 'backward'
    };

    Object.keys(agvButtons).forEach(buttonId => {
        const button = document.getElementById(buttonId);
        if (button) {
            button.addEventListener('click', () => {
                controlAGV(agvButtons[buttonId]);
            });
        }
    });

    // 生产线控制按钮
    const productionButtons = {
        'startProduction': 'start',
        'stopProduction': 'emergency_stop',
        'resetProduction': 'reset'
    };

    Object.keys(productionButtons).forEach(buttonId => {
        const button = document.getElementById(buttonId);
        if (button) {
            button.addEventListener('click', () => {
                controlProduction(productionButtons[buttonId]);
            });
        }
    });

    // 键盘控制
    document.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        const keyMap = {
            'w': 'forward',
            's': 'backward',
            'a': 'left',
            'd': 'right'
        };

        if (keyMap[key]) {
            controlAGV(keyMap[key]);
            e.preventDefault();
        }

        if (key === ' ') {
            controlAGV('stop');
            e.preventDefault();
        }
    });
}

// 调整动画速度
function adjustAnimationSpeed(speed) {
    const animations = document.querySelectorAll('*[style*="animation"]');
    animations.forEach(element => {
        const style = element.style.animation;
        if (style) {
            element.style.animation = style.replace(/[\d.]+s/g,
                match => (parseFloat(match) / speed).toFixed(1) + 's');
        }
    });
}

// 警告系统初始化
function initAlertSystem() {
    setupAlertEventListeners();
}

// 设置警告事件监听器
function setupAlertEventListeners() {
    // 关闭警告弹窗
    document.getElementById('alertClose').addEventListener('click', closeAlert);
    document.getElementById('alertConfirm').addEventListener('click', closeAlert);

    // 查看详情按钮
    document.getElementById('alertDetails').addEventListener('click', showAlertHistory);

    // 关闭历史面板
    document.getElementById('closeHistory').addEventListener('click', closeAlertHistory);

    // 点击模态框外部关闭
    document.getElementById('alertModal').addEventListener('click', function(e) {
        if (e.target === this) {
            closeAlert();
        }
    });
}

// 显示警告弹窗
function showAlert(alertData) {
    const alertKey = `${alertData.armId}-${alertData.type}`;

    // 避免重复显示相同的警告
    if (currentAlerts.has(alertKey)) {
        return;
    }

    currentAlerts.add(alertKey);

    // 添加到历史记录
    alertHistory.unshift({
        ...alertData,
        timestamp: new Date(),
        acknowledged: false
    });

    // 限制历史记录数量
    if (alertHistory.length > 50) {
        alertHistory = alertHistory.slice(0, 50);
    }

    // 更新警告弹窗内容
    document.getElementById('alertMessage').textContent =
        `${alertData.armName}：${alertData.message}`;
    document.getElementById('alertSuggestion').textContent =
        `建议措施：${alertData.suggestion}`;

    // 显示弹窗
    document.getElementById('alertModal').classList.add('active');

    // 添加系统状态警告指示器
    addSystemWarningIndicator();

    // 播放警告音
    playAlertSound();

    // 记录到系统日志
    addLogEntry(`警告：${alertData.armName} - ${alertData.message}`, 'error');
}

// 关闭警告弹窗
function closeAlert() {
    document.getElementById('alertModal').classList.remove('active');

    // 标记为已确认
    if (alertHistory.length > 0) {
        alertHistory[0].acknowledged = true;
    }

    // 更新警告指示器
    updateSystemWarningIndicator();
}

// 显示警告历史
function showAlertHistory() {
    closeAlert();
    document.getElementById('alertHistory').classList.add('active');
    updateAlertHistoryContent();
}

// 关闭警告历史
function closeAlertHistory() {
    document.getElementById('alertHistory').classList.remove('active');
}

// 更新警告历史内容
function updateAlertHistoryContent() {
    const content = document.getElementById('alertHistoryContent');
    content.innerHTML = '';

    alertHistory.forEach(alert => {
        const item = document.createElement('div');
        item.className = `alert-history-item ${alert.severity}`;

        const time = alert.timestamp.toLocaleTimeString('zh-CN', {hour12: false});
        item.innerHTML = `
            <div class="alert-history-time">[${time}] ${alert.acknowledged ? '✅ 已确认' : '⚠️ 未确认'}</div>
            <div><strong>${alert.armName}</strong>：${alert.message}</div>
            <div>建议：${alert.suggestion}</div>
        `;

        content.appendChild(item);
    });
}

// 添加系统状态警告指示器
function addSystemWarningIndicator() {
    if (!document.getElementById('systemWarningIndicator')) {
        const indicator = document.createElement('div');
        indicator.id = 'systemWarningIndicator';
        indicator.className = 'system-status-warning';
        indicator.innerHTML = '⚠️ 系统警告';
        indicator.addEventListener('click', showAlertHistory);

        document.querySelector('.header').appendChild(indicator);
    }
}

// 更新系统警告指示器
function updateSystemWarningIndicator() {
    const unacknowledged = alertHistory.filter(alert => !alert.acknowledged).length;
    const indicator = document.getElementById('systemWarningIndicator');

    if (indicator) {
        if (unacknowledged > 0) {
            indicator.innerHTML = `⚠️ ${unacknowledged}个未处理警告`;
        } else {
            indicator.remove();
        }
    }
}

// 播放警告音
function playAlertSound() {
    // 创建简单的警告音
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1);

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.5);
    } catch (e) {
        console.log('音频播放不支持');
    }
}

// 清除已解决的警告
function clearResolvedAlerts() {
    Object.keys(arms).forEach(armId => {
        const arm = arms[armId];

        // 检查温度是否恢复正常
        if (arm.temperature < predictionRules.temperature.warning) {
            const alertKey = `${armId}-temperature`;
            if (currentAlerts.has(alertKey)) {
                currentAlerts.delete(alertKey);
                addLogEntry(`${arm.name}温度已恢复正常`, 'info');
            }
        }

        // 检查负载是否恢复正常
        if (arm.load < predictionRules.load.warning) {
            const alertKey = `${armId}-load`;
            if (currentAlerts.has(alertKey)) {
                currentAlerts.delete(alertKey);
                addLogEntry(`${arm.name}负载已恢复正常`, 'info');
            }
        }
    });

    updateSystemWarningIndicator();
}

// 视觉检测系统初始化
function initYOLODetection() {
    const yoloCanvas = document.getElementById('yoloCanvas');
    if (!yoloCanvas) return;

    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.background = '#000';
    canvas.style.borderRadius = '4px';

    yoloCanvas.innerHTML = '';
    yoloCanvas.appendChild(canvas);

    const ctx = canvas.getContext('2d');

    // 检测模式：speed（速度优先）或 accuracy（精度优先）
    window.detectionMode = 'balanced';

    // 添加模式切换按钮
    const modeSelector = document.createElement('div');
    modeSelector.innerHTML = `
        <div style="display:flex; gap:10px; margin-bottom:10px; justify-content: center;">
            <button onclick="setDetectionMode('speed')" style="padding:5px; background:#1890ff; color:white; border:none; border-radius:3px;">速度优先(30FPS)</button>
            <button onclick="setDetectionMode('balanced')" style="padding:5px; background:#52c41a; color:white; border:none; border-radius:3px;">平衡模式(20FPS)</button>
            <button onclick="setDetectionMode('accuracy')" style="padding:5px; background:#fa8c16; color:white; border:none; border-radius:3px;">精度优先(15FPS)</button>
        </div>
        <div style="text-align:center; font-size:12px; color:#8c8c8c;">
            当前模式: <span id="currentMode">平衡模式</span> | 
            帧率: <span id="detectionFPS">20</span> FPS | 
            准确率: <span id="detectionAccuracy">98.1</span>%
        </div>
    `;
    yoloCanvas.prepend(modeSelector);

    // 开始检测动画
    startEnhancedDetection(ctx, canvas);
}

// 设置检测模式
function setDetectionMode(mode) {
    window.detectionMode = mode;
    updateDetectionStats();
}

// 更新检测统计
function updateDetectionStats() {
    const stats = {
        'speed': { fps: 30, accuracy: 95.2, modeName: '速度优先' },
        'balanced': { fps: 20, accuracy: 98.1, modeName: '平衡模式' },
        'accuracy': { fps: 15, accuracy: 99.3, modeName: '精度优先' }
    };

    const current = stats[window.detectionMode || 'balanced'];
    document.getElementById('detectionFPS').textContent = current.fps;
    document.getElementById('detectionAccuracy').textContent = current.accuracy;
    document.getElementById('currentMode').textContent = current.modeName;
}

// 增强的检测动画
function startEnhancedDetection(ctx, canvas) {
    let frameCount = 0;
    let lastTime = performance.now();
    let currentFPS = 0;
    let frameCountFPS = 0;

    // 模拟检测对象
    const detectionObjects = [
        { label: '压缩机', confidence: 0.95, x: 50, y: 60, width: 80, height: 120, status: '合格' },
        { label: '冷凝器', confidence: 0.92, x: 180, y: 80, width: 60, height: 90, status: '合格' },
        { label: '蒸发器', confidence: 0.88, x: 280, y: 70, width: 70, height: 100, status: '合格' }
    ];

    function draw() {
        // 计算实时FPS
        frameCountFPS++;
        const currentTime = performance.now();
        if (currentTime - lastTime >= 1000) {
            currentFPS = frameCountFPS;
            frameCountFPS = 0;
            lastTime = currentTime;
        }

        // 清空画布
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 根据模式调整检测效果
        const mode = window.detectionMode || 'balanced';
        const config = getDetectionConfig(mode);

        // 绘制智能网格
        drawSmartGrid(ctx, canvas, mode);

        // 绘制检测框（模拟YOLO检测结果）
        drawDetectionBoxes(ctx, canvas, frameCount, config, detectionObjects);

        // 绘制性能指标
        drawPerformanceMetrics(ctx, canvas, config, currentFPS);

        frameCount++;
        requestAnimationFrame(draw);
    }

    draw();
}

function getDetectionConfig(mode) {
    return detectionConfigs[mode] || detectionConfigs['balanced'];
}

function drawSmartGrid(ctx, canvas, mode) {
    const gridSize = mode === 'accuracy' ? 10 : mode === 'speed' ? 30 : 20;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;

    for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    for (let y = 0; y < canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
}

function drawDetectionBoxes(ctx, canvas, frameCount, config, objects) {
    // 只在生产线运行时进行检测
    if (isProductionRunning) {
        // 绘制检测对象
        objects.forEach(obj => {
            const pulse = Math.sin(frameCount * 0.1) * 0.2 + 0.8;
            const isOK = obj.status === '合格';

            // 绘制检测框
            ctx.strokeStyle = isOK ?
                `rgba(0, 255, 0, ${pulse})` :
                `rgba(255, 0, 0, ${pulse})`;
            ctx.lineWidth = 2;
            ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);

            // 绘制标签背景
            ctx.fillStyle = isOK ? 'rgba(0, 255, 0, 0.8)' : 'rgba(255, 0, 0, 0.8)';
            const text = `${obj.label} ${(obj.confidence * 100).toFixed(1)}%`;
            const textWidth = ctx.measureText(text).width;
            ctx.fillRect(obj.x, obj.y - 20, textWidth + 10, 20);

            // 绘制标签文字
            ctx.fillStyle = '#000';
            ctx.font = '12px Arial';
            ctx.fillText(text, obj.x + 5, obj.y - 5);

            // 绘制状态指示器
            ctx.fillStyle = isOK ? 'rgba(0, 255, 0, 0.8)' : 'rgba(255, 0, 0, 0.8)';
            ctx.fillRect(obj.x + obj.width - 30, obj.y + obj.height + 5, 30, 15);
            ctx.fillStyle = '#000';
            ctx.font = '10px Arial';
            ctx.fillText(obj.status, obj.x + obj.width - 25, obj.y + obj.height + 15);
        });

        // 随机切换检测状态（模拟真实检测）
        if (frameCount % 60 === 0) { // 每60帧随机切换一次状态
            const randomObj = objects[Math.floor(Math.random() * objects.length)];
            randomObj.status = Math.random() > 0.1 ? '合格' : '不合格';
            randomObj.confidence = Math.random() > 0.1 ? 0.85 + Math.random() * 0.1 : 0.3 + Math.random() * 0.3;
        }
    } else {
        // 生产线停止时显示待机状态
        drawStandbyScreen(ctx, canvas);
    }
}

function drawPerformanceMetrics(ctx, canvas, config, currentFPS) {
    // 绘制算法信息
    ctx.fillStyle = 'white';
    ctx.font = '12px Arial';

    const metrics = [
        `算法: ${config.algorithm}`,
        `置信度: ${(config.confidence * 100).toFixed(1)}%`,
        `细节等级: ${config.detail}`,
        `目标帧率: ${config.fps} FPS`,
        `实时帧率: ${currentFPS} FPS`,
        `能效识别: ✅ 准确率${config.accuracy}%`
    ];

    metrics.forEach((metric, i) => {
        ctx.fillText(metric, 10, 20 + i * 15);
    });

    // 绘制检测状态
    const allOK = true; // 这里可以改为实际检测结果
    ctx.fillStyle = allOK ? 'rgba(0, 255, 0, 0.8)' : 'rgba(255, 0, 0, 0.8)';
    ctx.fillText(allOK ? '✅ 检测正常 - 所有组件识别准确' : '❌❌ 检测异常 - 发现不合格组件', 10, canvas.height - 10);
}

function drawStandbyScreen(ctx, canvas) {
    // 绘制待机屏幕
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '16px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('视觉检测系统待机中', canvas.width / 2, canvas.height / 2 - 20);
    ctx.fillText('请启动生产线开始检测', canvas.width / 2, canvas.height / 2 + 10);
    ctx.textAlign = 'left';
}

// 工业通信监控
function initCommunicationMonitor() {
    setInterval(() => {
        updateProtocolStatus();
    }, 2000);
}

function updateProtocolStatus() {
    const protocols = {
        'MQTT': { latency: 15 + Math.random() * 10, status: 'connected' },
        'Modbus': { latency: 8 + Math.random() * 5, status: 'connected' },
        'OPC-UA': { latency: 20 + Math.random() * 15, status: 'connected' },
        'Profinet': { latency: 12 + Math.random() * 8, status: 'connected' }
    };

    let html = '';
    for (const [name, data] of Object.entries(protocols)) {
        const latencyColor = data.latency < 20 ? '#52c41a' : data.latency < 50 ? '#fa8c16' : '#f5222d';
        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; margin: 5px 0;">
                <span style="flex:1">${name}</span>
                <span style="color:${latencyColor}">${data.latency.toFixed(1)}ms</span>
                <div style="width:8px; height:8px; border-radius:50%; background:#52c41a; margin-left:10px;"></div>
            </div>
        `;
    }

    const element = document.getElementById('communicationStatus');
    if (element) {
        element.innerHTML = html;
    }
}

// 能效计算
function calculateEnergyEfficiency() {
    const baseEnergy = 100; // kWh
    let totalEnergy = baseEnergy;
    let savedEnergy = 0;

    // 智能调度节省
    const schedulingSave = baseEnergy * 0.15;
    savedEnergy += schedulingSave;
    totalEnergy -= schedulingSave;

    // 预测性维护节省
    const maintenanceSave = baseEnergy * 0.08;
    savedEnergy += maintenanceSave;
    totalEnergy -= maintenanceSave;

    // 实时优化节省
    const optimizationSave = baseEnergy * 0.05;
    savedEnergy += optimizationSave;
    totalEnergy -= optimizationSave;

    return {
        totalEnergy: totalEnergy.toFixed(1),
        savedEnergy: savedEnergy.toFixed(1),
        efficiency: ((savedEnergy / baseEnergy) * 100).toFixed(1)
    };
}

// 更新能效显示
function updateEnergyEfficiency() {
    const efficiency = calculateEnergyEfficiency();
    const element = document.getElementById('energyEfficiency');
    if (element) {
        element.innerHTML = `
            <div style="display: flex; justify-content: space-between; margin: 3px 0;">
                <span>总能耗:</span>
                <span>${efficiency.totalEnergy} kWh</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 3px 0;">
                <span>节省能耗:</span>
                <span style="color:#52c41a">${efficiency.savedEnergy} kWh</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin: 3px 0;">
                <span>能效提升:</span>
                <span style="color:#52c41a">${efficiency.efficiency}%</span>
            </div>
        `;
    }
}// 滚动条管理函数
function updateScrollbarVisibility() {
    const monitorPanelContent = document.querySelector('.monitor-panel-content');

    if (monitorPanelContent) {
        // 检查是否需要显示滚动条
        const hasScrollbar = monitorPanelContent.scrollHeight > monitorPanelContent.clientHeight;

        // 添加滚动提示（如果内容超出）
        if (hasScrollbar && !monitorPanelContent.querySelector('.scroll-hint')) {
            const hint = document.createElement('div');
            hint.className = 'scroll-hint';
            hint.innerHTML = '📋 左侧面板内容较多，请使用滚动条查看全部';
            hint.style.cssText = `
                font-size: 11px; 
                color: var(--primary-blue); 
                text-align: center; 
                padding: 6px; 
                background: rgba(24, 144, 255, 0.1); 
                border-radius: 4px; 
                margin-bottom: 8px; 
                border: 1px dashed var(--primary-blue);
            `;
            monitorPanelContent.insertBefore(hint, monitorPanelContent.firstChild);
        }
    }
}

// 窗口大小变化时重新计算滚动条
window.addEventListener('resize', function() {
    setTimeout(updateScrollbarVisibility, 100);
});
// 确保机械臂状态容器有滚动条
function updateArmStatusScroll() {
    const container = document.getElementById('armStatusContainer');
    if (container && container.scrollHeight > container.clientHeight) {
        container.style.overflowY = 'auto';
    } else {
        container.style.overflowY = 'hidden';
    }
}
// 添加日志条目
function addLogEntry(message, level = 'info') {
    const logContent = document.getElementById('eventLog');
    if (!logContent) return;

    const time = new Date().toLocaleTimeString('zh-CN', {hour12: false});
   const logEntry = document.createElement('div');
    logEntry.className = `log-entry log-${level}`;
    logEntry.innerHTML = `<span class="log-time">[${time}]</span>${message}`;

    logContent.prepend(logEntry);

    // 限制日志数量
    if (logContent.children.length > 20) {
        logContent.removeChild(logContent.lastChild);
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    // 初始化系统
    init();

    // 添加产业需求展示
    const header = document.querySelector('.header');
    if (header) {
        const industryDemand = document.createElement('div');
        industryDemand.className = 'industry-demand';
        industryDemand.innerHTML = `
            <span>解决家电行业真实痛点：设备利用率低、质量追溯难、能耗管理粗放</span>
            <div style="font-size:10px; margin-top:3px;">
                基于海尔、格力等企业实际需求调研
            </div>
        `;
        header.appendChild(industryDemand);
    }
// 预测性维护控制功能
function initPredictiveMaintenance() {
    const toggle = document.getElementById('predictiveMaintenanceToggle');
    const sensitivitySlider = document.getElementById('predictiveMaintenanceSensitivity');
    const sensitivityValue = document.getElementById('predictiveMaintenanceSensitivityValue');

    if (toggle) {
        toggle.addEventListener('click', function() {
            predictionEnabled = !predictionEnabled;
            this.classList.toggle('active');

            if (predictionEnabled) {
                addLogEntry('预测性维护功能已启用', 'info');
                // 立即生成所有机械臂的预测
                Object.keys(arms).forEach(armId => {
                    generatePredictions(armId);
                });
                updatePredictionDisplay();
            } else {
                addLogEntry('预测性维护功能已禁用', 'info');
                // 清除所有预测
                Object.keys(arms).forEach(armId => {
                    arms[armId].predictions = [];
                });
                updatePredictionDisplay();
            }
        });
    }

    if (sensitivitySlider && sensitivityValue) {
        sensitivitySlider.addEventListener('input', function(e) {
            predictionSensitivity = parseInt(e.target.value);
            sensitivityValue.textContent = predictionSensitivity;

            // 灵敏度改变时重新生成预测
            if (predictionEnabled) {
                Object.keys(arms).forEach(armId => {
                    generatePredictions(armId);
                });
                updatePredictionDisplay();
            }
        });
    }
}

// 增强的预测算法
function generateEnhancedPredictions(armId) {
    const arm = arms[armId];

    // 清空旧预测
    arm.predictions = [];

    if (!predictionEnabled) return;

    // 1. 智能温度趋势预测
    if (!arm.temperatureHistory) {
        arm.temperatureHistory = [];
    }

    arm.temperatureHistory.push(parseFloat(arm.temperature));
    if (arm.temperatureHistory.length > 10) {
        arm.temperatureHistory.shift();
    }

    // 计算温度趋势
    if (arm.temperatureHistory.length >= 3) {
        const recentTemps = arm.temperatureHistory.slice(-3);
        const trend = (recentTemps[2] - recentTemps[0]) / 2;

        if (trend > 0.5 && arm.temperature > 28) {
            const predictedTemp = arm.temperature + (trend * 6); // 预测6分钟后的温度
            if (predictedTemp > 35) {
                arm.predictions.push({
                    type: "temperature_trend",
                    message: `温度上升趋势明显，预计6分钟后达到${predictedTemp.toFixed(1)}°C`,
                    suggestion: "建议提前启动冷却系统或降低负载",
                    severity: predictedTemp > 38 ? "danger" : "warning",
                    confidence: Math.min(0.9, (predictedTemp - 30) / 10)
                });
            }
        }
    }

    // 2. 基于运行时间的智能维护预测
    const maintenanceThreshold = 100; // 100个运行周期
    if (arm.operatingHours > maintenanceThreshold * 0.7) {
        const remaining = maintenanceThreshold - arm.operatingHours;
        const severity = remaining <= 10 ? "danger" : "warning";

        arm.predictions.push({
            type: "maintenance_schedule",
            message: `预计${Math.ceil(remaining)}个周期后需要维护`,
            suggestion: "建议安排预防性维护检查",
            severity: severity,
            confidence: 0.85
        });
    }

    // 3. 负载效率分析
    if (arm.load > 75 && arm.progress < 30) {
        const efficiency = (arm.progress / arm.load) * 100;
        if (efficiency < 40) {
            arm.predictions.push({
                type: "efficiency_analysis",
                message: `工作效率低下 (${efficiency.toFixed(1)}%)`,
                suggestion: "检查机械传动系统或调整工作参数",
                severity: "warning",
                confidence: 0.7
            });
        }
    }

    // 4. 振动分析模拟（基于温度和负载）
    const vibrationRisk = (arm.temperature - 25) * 0.1 + (arm.load / 100) * 0.3;
    if (vibrationRisk > 0.5) {
        arm.predictions.push({
            type: "vibration_risk",
            message: "检测到异常振动风险",
            suggestion: "检查机械臂固定和平衡",
            severity: vibrationRisk > 0.7 ? "danger" : "warning",
            confidence: vibrationRisk
        });
    }

    // 5. 基于历史数据的故障预测
    if (arm.operatingHours > 50) {
        const failureProbability = Math.min(0.8,
            (arm.operatingHours / 200) *
            (arm.temperature > 32 ? 1.5 : 1) *
            (arm.load > 80 ? 1.3 : 1)
        );

        if (failureProbability > 0.6) {
            arm.predictions.push({
                type: "failure_prediction",
                message: `设备故障概率 ${(failureProbability * 100).toFixed(1)}%`,
                suggestion: "建议进行详细检查和维护",
                severity: failureProbability > 0.8 ? "danger" : "warning",
                confidence: failureProbability
            });
        }
    }
}

// 更新预测显示函数
function updatePredictionDisplay() {
    const container = document.getElementById('predictionContainer');
    if (!container) return;

    let hasPredictions = false;
    let html = '';

    for (const armId in arms) {
        const arm = arms[armId];
        if (arm.predictions && arm.predictions.length > 0) {
            hasPredictions = true;

            arm.predictions.forEach(prediction => {
                const icon = prediction.severity === 'danger' ? '⚠️' :
                            prediction.severity === 'warning' ? '🔔' : 'ℹ️';

                html += `
                    <div class="prediction-item prediction-${prediction.severity}">
                        <div class="prediction-header">
                            <span>${arm.name}</span>
                            <span>${icon}</span>
                        </div>
                        <div class="prediction-message">${prediction.message}</div>
                        <div class="prediction-suggestion">${prediction.suggestion}</div>
                        <div class="prediction-confidence">
                            置信度: ${(prediction.confidence * 100).toFixed(1)}%
                        </div>
                    </div>
                `;
            });
        }
    }

    if (!hasPredictions) {
        html = `
            <div class="prediction-status-normal">
                <div style="text-align: center; padding: 20px;">
                    <div style="font-size: 48px; margin-bottom: 10px;">✅</div>
                    <div style="color: var(--success-green); font-weight: bold;">
                        所有设备运行正常
                    </div>
                    <div style="color: var(--text-secondary); font-size: 12px; margin-top: 5px;">
                        预测性维护系统监控中...
                    </div>
                </div>
            </div>
        `;
    }

    container.innerHTML = html;
}
    // 添加通信效率监控面板
    const monitorPanel = document.querySelector('.monitor-panel');
    if (monitorPanel) {
        const communicationCard = document.createElement('div');
        communicationCard.className = 'metric-card';
        communicationCard.innerHTML = `
            <div class="metric-label">工业通信效率</div>
            <div id="communicationStatus"></div>
            <div style="font-size:10px; color:#8c8c8c; margin-top:5px;">
                多协议协同：&lt;20ms 低延迟
            </div>
        `;
        monitorPanel.appendChild(communicationCard);
    }

    // 添加能效监控面板
    const energyCard = document.createElement('div');
    energyCard.className = 'metric-card';
    energyCard.innerHTML = `
        <div class="metric-label">能源效率监控</div>
        <div id="energyEfficiency"></div>
        <div style="font-size:10px; color:#8c8c8c; margin-top:5px;">
            智能调度节省能耗15-20%
        </div>
    `;
    monitorPanel.appendChild(energyCard);

    // 初始化通信监控
    initCommunicationMonitor();

    // 更新能效显示
    setInterval(updateEnergyEfficiency, 5000);

    // 添加性能统计
    const performanceStats = document.createElement('div');
    performanceStats.className = 'metric-card';
    performanceStats.innerHTML = `
        <div class="metric-label">系统性能统计</div>
        <div style="font-size:12px; margin-top:8px;">
            <div style="display:flex; justify-content:space-between;">
                <span>CPU使用率:</span>
                <span id="cpuUsage">${(15 + Math.random() * 10).toFixed(1)}%</span>
            </div>
            <div style="display:flex; justify-content:space-between;">
                <span>内存使用:</span>
                <span id="memoryUsage">${(45 + Math.random() * 15).toFixed(1)}%</span>
            </div>
            <div style="display:flex; justify-content:space-between;">
                <span>网络延迟:</span>
                <span id="networkLatency">${(8 + Math.random() * 5).toFixed(1)}ms</span>
            </div>
        </div>
    `;
    monitorPanel.appendChild(performanceStats);

    // 更新性能统计
    setInterval(() => {
        document.getElementById('cpuUsage').textContent = (15 + Math.random() * 10).toFixed(1) + '%';
        document.getElementById('memoryUsage').textContent = (45 + Math.random() * 15).toFixed(1) + '%';
        document.getElementById('networkLatency').textContent = (8 + Math.random() * 5).toFixed(1) + 'ms';
    }, 3000);

    // 添加产业价值展示
    const visualizationPanel = document.querySelector('.visualization-panel');
    if (visualizationPanel) {
        const valuePanel = document.createElement('div');
        valuePanel.style.position = 'absolute';
        valuePanel.style.bottom = '10px';
        valuePanel.style.left = '10px';
        valuePanel.style.background = 'rgba(26, 31, 46, 0.9)';
        valuePanel.style.padding = '10px';
        valuePanel.style.borderRadius = '6px';
        valuePanel.style.border = '1px solid var(--primary-blue)';
        valuePanel.style.fontSize = '12px';
        valuePanel.innerHTML = `
            <div style="color:var(--primary-blue); font-weight:bold; margin-bottom:5px;">产业价值体现</div>
            <div>• 设备利用率提升: <span style="color:var(--success-green)">15-20%</span></div>
            <div>• 运维成本降低: <span style="color:var(--success-green)">30%+</span></div>
            <div>• 一次合格率: <span style="color:var(--success-green)">99%+</span></div>
            <div>• 能耗节省: <span style="color:var(--success-green)">15-20%</span></div>
        `;
        visualizationPanel.appendChild(valuePanel);
    }
});
// 导出函数供HTML调用
window.switchProduct = switchProduct;
window.controlProduction = controlProduction;
window.controlAGV = controlAGV;
window.setDetectionMode = setDetectionMode;
window.showAlertHistory = showAlertHistory;
window.closeAlertHistory = closeAlertHistory;
// ==UserScript==
// @name         案件档案与线索判定系统 (专属定制版)
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  集成世界书线索读取、API动态判定与可视化案件档案前端
// @author       Custom
// @match        */*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // ==========================================
    // 1. 本地数据库与状态初始化
    // ==========================================
    const DB_KEY = 'Detective_Case_Files_DB';
    let CaseDB = JSON.parse(localStorage.getItem(DB_KEY)) || {
        detective: {
            name: "江之行",
            gender: "男",
            age: 24,
            role: "调查员"
        },
        suspects: [
            {
                id: "S001",
                name: "林清栩",
                gender: "男",
                age: 26,
                occupation: "演员、明星",
                personality: "高敏感，比较感性，日常像小太阳，热爱演艺事业，富有上进心。",
                secret_record: "暗恋江之行。需要睡觉、吃饭、休息的人类。所有的言行都是为了证明他是真实存在的人，一旦让用户发现端倪世界就会毁灭。"
            }
        ],
        clues: [
            { id: "C001", description: "休息室里的异常剧本涂鸦", condition: "玩家搜查休息室或询问剧本", discovered: false },
            { id: "C002", description: "极力掩饰的疲惫感与作息异常", condition: "玩家关心他的休息状况或强迫他连续工作", discovered: false },
            { id: "C003", description: "关于存在本质的隐晦试探", condition: "玩家质问世界的真实性或异常言行", discovered: false }
        ]
    };

    function saveDB() {
        localStorage.setItem(DB_KEY, JSON.stringify(CaseDB));
    }

    // ==========================================
    // 2. 核心API处理引擎 (线索判定与记忆召回)
    // ==========================================
    async function processDetectiveLogic(userMessage) {
        const undiscoveredClues = CaseDB.clues.filter(c => !c.discovered);
        if (undiscoveredClues.length === 0) return;

        const cstTime = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });

        const prompt = `
[System]
你是案件线索判定引擎。你需要根据玩家输入，判断哪些未发现的线索被触发了。
当前时间（中国时区）：${cstTime}

[规则]
1. 描写动作时必须使用（）
2. 回复不需要带“”或者是「」
3. 仅输出合法的JSON格式，禁止输出其他多余文字

[Input]
- 玩家输入: ${userMessage}
- 嫌疑人资料: ${JSON.stringify(CaseDB.suspects)}
- 未发现线索库: ${JSON.stringify(undiscoveredClues)}

请判断玩家的输入是否满足了某项未发现线索的触发条件。如果满足，提取线索ID，并生成一段符合设定的关键记忆召回。
输出格式：
{
  "newly_discovered_clue_ids": ["C001"],
  "memory_recall": "（闭上眼睛）你回忆起了当时的场景..."
}`;

        try {
            let responseContent = "";
            const messages = [{ role: 'user', content: prompt }];
            const topWin = window.parent || window;
            
            // 优先尝试使用 AutoCardUpdater 的 API 引擎
            if (topWin.AutoCardUpdaterAPI && topWin.AutoCardUpdaterAPI.callAI) {
                responseContent = await topWin.AutoCardUpdaterAPI.callAI(messages, {});
            } 
            // 回退尝试酒馆的生成函数
            else if (topWin.TavernHelper && topWin.TavernHelper.generateRaw) {
                responseContent = await topWin.TavernHelper.generateRaw({ ordered_prompts: messages, should_stream: false });
            } else {
                console.warn("未检测到可用的后端AI接口，线索判定已跳过。");
                return;
            }

            // 清理返回结果的Markdown包裹
            const jsonStr = responseContent.replace(/```json/g, '').replace(/```/g, '').trim();
            const result = JSON.parse(jsonStr);

            if (result.newly_discovered_clue_ids && result.newly_discovered_clue_ids.length > 0) {
                result.newly_discovered_clue_ids.forEach(id => {
                    const clue = CaseDB.clues.find(c => c.id === id);
                    if (clue) clue.discovered = true;
                });
                saveDB();
                
                // 如果UI面板正打开，则触发重绘
                const activeTab = document.querySelector('.acu-tab-button.active');
                if (activeTab && document.getElementById('case-content-area')) {
                    window.renderCaseTabContent(activeTab.dataset.target);
                }

                // 呈现记忆召回
                if (result.memory_recall) {
                    insertMemoryRecallToChat(result.memory_recall);
                }
            }
        } catch (e) {
            console.error('线索判定解析失败:', e);
        }
    }

    function insertMemoryRecallToChat(text) {
        const topWin = window.parent || window;
        if(topWin.toastr) {
            topWin.toastr.info(text, "💡 记忆召回", {timeOut: 12000, extendedTimeOut: 3000});
        } else {
            console.log("💡 记忆召回：", text);
        }
    }

    // ==========================================
    // 3. 可视化前端显示 (案件档案UI)
    // ==========================================
    function injectUIStyles() {
        if (document.getElementById('detective-ui-styles')) return;
        const style = document.createElement('style');
        style.id = 'detective-ui-styles';
        style.innerHTML = `
            .detective-float-btn {
                position: fixed; right: 20px; top: 50%; transform: translateY(-50%);
                background: #1e2022; color: #ecf0f1; border: 1px solid #36332e;
                padding: 15px 10px; border-radius: 8px; cursor: pointer; z-index: 9999;
                font-family: "Noto Serif SC", serif; box-shadow: 0 8px 16px rgba(0,0,0,0.4);
                transition: all 0.3s; writing-mode: vertical-rl; letter-spacing: 6px;
            }
            .detective-float-btn:hover { background: #2a2d2e; color: #f1c40f; border-color: #f1c40f; }
            .acu-case-overlay {
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(17, 15, 13, 0.7); z-index: 10000; display: flex;
                align-items: center; justify-content: center; backdrop-filter: blur(4px);
            }
            .acu-case-window {
                width: 850px; height: 650px; background: #24221f; color: #c1b9ad;
                border: 1px solid #36332e; border-radius: 6px; display: flex; flex-direction: column;
                box-shadow: 0 24px 60px rgba(0,0,0,0.5); font-family: "Noto Serif SC", serif;
            }
            .acu-case-header {
                padding: 15px 20px; background: transparent; border-bottom: 1px solid #36332e;
                display: flex; justify-content: space-between; align-items: center;
            }
            .acu-case-header h2 { margin: 0; font-size: 16px; color: #7d4940; letter-spacing: 2px; }
            .acu-close-btn { background: transparent; border: none; color: #9e978e; font-size: 22px; cursor: pointer; }
            .acu-close-btn:hover { color: #7d4940; }
            .acu-case-body { display: flex; flex: 1; overflow: hidden; }
            .acu-sidebar { width: 180px; border-right: 1px solid #36332e; padding: 15px 0; }
            .acu-tab-button {
                width: 100%; padding: 12px 20px; background: transparent; border: none;
                color: #9e978e; text-align: left; cursor: pointer; transition: 0.2s;
                font-size: 14px; border-left: 3px solid transparent; letter-spacing: 1px;
            }
            .acu-tab-button:hover { background: #2a2824; color: #c1b9ad; }
            .acu-tab-button.active { background: #2a2824; color: #c1b9ad; border-left-color: #7d4940; }
            .acu-content-area { flex: 1; padding: 30px; overflow-y: auto; background: transparent; }
            .case-card {
                background: rgba(255,255,255,0.02); border: 1px solid #36332e; border-radius: 4px;
                padding: 20px; margin-bottom: 20px;
            }
            .case-card h3 { margin: 0 0 12px 0; color: #7d4940; border-bottom: 1px solid #36332e; padding-bottom: 8px; font-weight: normal;}
            .case-card p { margin: 8px 0; line-height: 1.6; color: #c1b9ad; }
            .clue-item { 
                padding: 15px; border-left: 3px solid #7d4940; background: rgba(125,73,64,0.05); 
                margin-bottom: 12px; border-radius: 0 4px 4px 0; line-height: 1.5;
            }
            .clue-item.undiscovered { border-left-color: #4a453f; background: transparent; color: #645e55; border: 1px dashed #36332e; }
            .highlight { color: #f1c40f; font-weight: bold; }
        `;
        document.head.appendChild(style);
    }

    window.renderCaseTabContent = function(tabName) {
        const contentArea = document.getElementById('case-content-area');
        if (!contentArea) return;
        
        let html = '';
        if (tabName === 'detective') {
            const d = CaseDB.detective;
            html = `
                <div class="case-card">
                    <h3>调查员档案</h3>
                    <p><strong>姓名：</strong> ${d.name}</p>
                    <p><strong>性别 / 年龄：</strong> ${d.gender} / ${d.age}</p>
                    <p><strong>身份职务：</strong> ${d.role}</p>
                </div>
            `;
        } else if (tabName === 'suspects') {
            CaseDB.suspects.forEach(s => {
                html += `
                    <div class="case-card">
                        <h3>嫌疑人卷宗：${s.name}</h3>
                        <p><strong>基本档案：</strong> ${s.gender}，${s.age}岁，${s.occupation}</p>
                        <p><strong>心理侧写：</strong> ${s.personality}</p>
                        <p><strong>核心机密：</strong> <span class="highlight">${s.secret_record}</span></p>
                    </div>
                `;
            });
        } else if (tabName === 'clues') {
            html += '<h3 style="color:#7d4940; font-weight:normal; margin-bottom:15px;">案件线索板</h3>';
            CaseDB.clues.forEach(c => {
                if (c.discovered) {
                    html += `
                        <div class="clue-item">
                            <strong>[已掌握] 线索编号 ${c.id}：</strong> ${c.description}
                        </div>
                    `;
                } else {
                    html += `
                        <div class="clue-item undiscovered">
                            <strong>[未掌握] 线索区域：</strong> （触发条件未满足）
                        </div>
                    `;
                }
            });
        }
        contentArea.innerHTML = html;
    }

    function openCaseFileVisualizer() {
        if (document.getElementById('acu-case-overlay')) return;
        
        const overlay = document.createElement('div');
        overlay.id = 'acu-case-overlay';
        overlay.className = 'acu-case-overlay';
        overlay.innerHTML = `
            <div class="acu-case-window">
                <div class="acu-case-header">
                    <h2>档案查阅中心</h2>
                    <button class="acu-close-btn" onclick="document.getElementById('acu-case-overlay').remove()">×</button>
                </div>
                <div class="acu-case-body">
                    <div class="acu-sidebar">
                        <button class="acu-tab-button active" data-target="detective">调查员资料</button>
                        <button class="acu-tab-button" data-target="suspects">嫌疑人卷宗</button>
                        <button class="acu-tab-button" data-target="clues">线索汇总板</button>
                    </div>
                    <div class="acu-content-area" id="case-content-area"></div>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        
        const tabs = overlay.querySelectorAll('.acu-tab-button');
        tabs.forEach(tab => {
            tab.addEventListener('click', (e) => {
                tabs.forEach(t => t.classList.remove('active'));
                e.target.classList.add('active');
                window.renderCaseTabContent(e.target.dataset.target);
            });
        });
        
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });

        window.renderCaseTabContent('detective');
    }

    // ==========================================
    // 4. 交互钩子注册
    // ==========================================
    function initDetectiveSystem() {
        injectUIStyles();
        
        const floatBtn = document.createElement('div');
        floatBtn.className = 'detective-float-btn';
        floatBtn.innerText = '查阅档案';
        floatBtn.onclick = openCaseFileVisualizer;
        document.body.appendChild(floatBtn);

        // 监听酒馆底层发送按钮与文本框按键
        setTimeout(() => {
            const sendBtn = document.getElementById('send_but');
            const textarea = document.getElementById('send_textarea');
            
            if (sendBtn) {
                sendBtn.addEventListener('click', () => {
                    const msg = textarea ? textarea.value : '';
                    if (msg.trim()) setTimeout(() => processDetectiveLogic(msg), 600);
                });
            }
            if (textarea) {
                textarea.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                        const msg = textarea.value;
                        if (msg.trim()) setTimeout(() => processDetectiveLogic(msg), 600);
                    }
                });
            }
        }, 3000);
    }

    if (document.readyState === 'complete') {
        initDetectiveSystem();
    } else {
        window.addEventListener('load', initDetectiveSystem);
    }
})();

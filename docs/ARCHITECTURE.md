# 架构设计 — Shinjuku Showdown

## 总览

```
┌─────────────────────────────┐        Socket.IO (WebSocket)        ┌──────────────────────────────┐
│  Browser A (Player 1)       │ ◄─────────────────────────────────► │  Node.js 单进程               │
│  ├─ UI 层 (DOM) 主页/大厅    │   room:create / room:join           │  ├─ Express 静态托管 client/  │
│  ├─ Phaser 3 Canvas 背景     │   player:select / player:ready      │  ├─ Socket.IO 事件层          │
│  └─ store ← 服务端快照       │   room:state (服务端广播)            │  └─ RoomManager 房间权威状态  │
└─────────────────────────────┘                                     └──────────────────────────────┘
┌─────────────────────────────┐                                                ▲
│  Browser B (Player 2)       │ ◄──────────────────────────────────────────────┘
└─────────────────────────────┘
```

核心原则：**服务端权威（Server-Authoritative）**。
客户端永远只发送"意图"，不发送"我现在的状态"。大厅阶段如此，
战斗阶段（位置/血量/技能）延续同一模型，天然防作弊、且两端画面一致。

## 模块职责

### 服务端

| 模块 | 职责 | 不负责 |
| --- | --- | --- |
| `server/index.js` | 组装 Express + HTTP + Socket.IO，健康检查，SPA 回退 | 业务规则 |
| `server/config.js` | 端口、人数上限、角色 ID 表等常量 | — |
| `server/rooms/RoomManager.js` | 房间生命周期与全部大厅规则校验，产出快照 | 网络 I/O |
| `server/socket/handlers.js` | 事件契约、ack 回复、按人广播个性化快照 | 规则判断（委托 RoomManager） |

RoomManager 与网络层解耦：它只吃 socketId 和参数、吐房间对象，
因此可以独立单元测试；将来换 Redis 存储也只改这一层。

### 前端

| 模块 | 职责 |
| --- | --- |
| `js/main.js` | 入口：事件绑定、邀请链接 `?room=` 解析、名字持久化 |
| `js/network/SocketClient.js` | Socket.IO 的 Promise 封装，超时与断线处理 |
| `js/state/store.js` | 极简可观察状态；`room` 字段是服务端快照原样存入 |
| `js/ui/render.js` | 纯渲染：连接状态、玩家槽位、角色卡、准备栏 |
| `js/data/characters.js` | 角色数据单一事实源（选角 UI 与未来战斗共用） |
| `js/game/BackdropScene.js` | Phaser 3 场景；未来与 BattleScene 并列注册 |

前端无构建步骤（原生 ES Modules + CDN 版 Phaser）。
若第二阶段代码量上来，迁移路径：Vite + TypeScript，目录结构不变。

## 房间与连接模型

- 房间码：6 位，字母表剔除 `0/O/1/I` 等易混淆字符，服务端用 `crypto.randomBytes` 生成并查重。
- 邀请链接：`/?room=XXXXXX`，打开自动填充房间码。
- 每房最多 2 人；第 3 人加入被拒绝（`房间已满`）。
- 房主：创建者为房主；房主离开/断线时，剩余玩家自动晋升房主且取消准备。
- 空房间立即回收；断线等同离开（第一阶段不做断线重连席位保留，第二阶段战斗中再评估）。
- 快照个性化：同一房间给每个接收者单独生成快照，带 `isYou` 标记，
  且不下发他人的 socketId。

## 事件契约（第一阶段）

客户端 → 服务端（均带 ack 回调 `{ ok, room?, error? }`）：

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `room:create` | `{ playerName }` | 创建房间并成为房主 |
| `room:join` | `{ roomId, playerName }` | 按房间码加入 |
| `room:leave` | `{}` | 离开当前房间 |
| `player:select` | `{ characterId }` | `sukuna` / `gojo`，重复选角被拒，换角取消准备 |
| `player:ready` | `{ ready }` | 未选角时准备被拒 |

服务端 → 客户端：

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `room:state` | 个性化房间快照 | 任何房间变化后广播给房内每位玩家 |

房间阶段机：`lobby` →（两人到齐 + 都选角 + 都准备）→ `ready-check`
→（第二阶段）→ `battle` → `round-end` → 回到 `lobby`。

## 战斗同步（第二阶段已实现）

- **模拟**：服务端以固定 tick（60Hz）推进战斗逻辑（位置、速度、判定框、血量、冷却），
  位于 `server/battle/`，与 Phaser 完全解耦；帧数据在 `shared/combat.mjs` 双端共享。
- **输入**：客户端每 tick 发送 `battle:input { seq, keys, pressed }`（held 状态 + 离散按压队列，服务端 10 tick 输入缓冲），
  服务端按序号消费，丢包不补发（下一 tick 的输入覆盖）。
- **快照**：服务端每 tick 广播 `battle:state`（位置/血量/能量/状态/连击），
  客户端以约 70ms 插值缓冲渲染，平滑网络抖动。
- **离散事件**：命中、技能释放、回合结束走 `battle:event`，保证特效/音效只触发一次。
- **地图**：2D 横版新宿街道，单层地面 + 左右边界，服务端 AABB 判定框/受击框/推挤框分离。
- **角色数据**：帧数据与数值在 `shared/combat.mjs`，服务端模拟与客户端动画共用。
- **模块划分**：PlayerController（输入）/ CharacterStateMachine（状态机）/
  CombatSystem（命中结算）/ HitboxSystem（判定框）/ ComboSystem（连招衰减）/
  SkillSystem（技能注册，第三阶段填充）/ EnergySystem（能量）/
  AnimationController（程序化动画）/ NetworkSync（同步与插值）。

## 部署与扩容

- 第一阶段：单进程即可，`PORT` 环境变量适配各 PaaS；前后端同源免 CORS。
- 分开部署前端时设 `CORS_ORIGIN`。
- 多实例：引入 `@socket.io/redis-adapter` 做跨进程广播，
  RoomManager 的 Map 换成 Redis 哈希；接口面已隔离，改动局限在存储层。
- 静态资源上 CDN 时，Phaser 已走 CDN；后续精灵图/音效同样可外置。

## 安全与校验

- 所有规则在服务端校验（人数、重复选角、准备前置条件），客户端禁用按钮只是体验优化。
- 玩家名在服务端截断至 16 字并在前端渲染时转义，防 XSS。
- 快照不泄露他人 socketId；房间码足够随机，枚举成本高。
- 后续若上线公网：给 `room:create` 加 IP 频率限制，房间加空闲超时回收。

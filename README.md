# Magpie-VTI

[magpie](https://usemagpie.ai) 的 VTI（[vps.town](https://vps.town)）供应商插件：用 VTI API Key 登录后，Key 可用的对话模型会出现在每个接入 magpie 的 Agent 里，VTC 剩余额度显示在 magpie 的用量卡片上。

- 供应商 id：`vti`，Agent 中的模型名为 `vti/<模型 ID>`
- 接口：Anthropic Messages，`https://vps.town/connector/ai/v1/messages`
- 用量：`GET https://vps.town/connector/ai/v1/usage`（只读，不消耗额度）

## 安装

从 GitHub 安装：

```sh
magpie plugin add github:XYZ1024-alt/Magpie-VTI
```

或从本地目录加载（magpie 直接加载该目录，需要先装好依赖）：

```sh
git clone git@github.com:XYZ1024-alt/Magpie-VTI.git
cd Magpie-VTI
bun install
magpie plugin add "$(pwd)"
```

在 bash / zsh 里写 Windows 路径时，请用 `D:/projects/magpie-vti` 或加引号的 `'D:\projects\magpie-vti'`，否则反斜杠会被 Shell 吃掉。

也可以在 magpie 窗口的 Plugins › Add a plugin 中选择该目录。

## 登录

```sh
magpie plugin login vti      # 粘贴 VTI API Key（sk-vt-…）
magpie plugin                # vti (VTI, N models)  signed in
magpie quota vti             # 查看剩余额度
```

Key 由 magpie 保存在其配置目录的 `plugin-auth.json`（权限 600）中，可以登录多个 Key，magpie 会在它们之间路由和故障转移。Key 失效（VTI 返回 401）时，账号会被标记为需要重新登录。

### 与同名自定义供应商并存

如果 magpie 里已经有一个 id 为 `vti` 的自定义供应商，插件的供应商可能会显示为 `vti-plugin`。确认插件的模型和用量正常后，删除旧的自定义供应商：

```sh
magpie provider rm vti
```

## 模型

登录后，模型列表取自该 Key 的 `GET /v1/models`：模型 ID 以接口返回为准（为 Key 自定义了映射时会是你设置的 ID），名称用 VTI 的显示名。登录前显示 VTI 的平台默认模型：

| 名称               | 默认 ID  |
| ------------------ | -------- |
| VTI Mote           | `vti-10` |
| VTI Comet          | `vti-4`  |
| VTI Planet         | `vti-5`  |
| VTI Nebula         | `vti-6`  |
| VTI Galaxy         | `vti-7`  |
| VTI Cosmos         | `vti-8`  |
| VTI Universe       | `vti-9`  |
| VTI Lork 4.3       | `vti-14` |
| VTI Lork 4.5       | `vti-15` |
| VTI Lork 4.7       | `vti-16` |
| VTI Legacy COP 4.6 | `vti-11` |

- 所有模型都按 VTI 的说明支持流式、函数工具和图片输入。
- 推理档位为 `low` / `medium` / `high` / `xhigh` / `max`。某个模型不支持其中的档位时，可以只开放一部分：

  ```sh
  magpie model efforts vti/claude-opus-4-6 low,medium,high,max
  ```

- 生图和生视频模型（VTI Lork Image `vti-18`、VTI Lork Video `vti-17`）只能通过 `/images`、`/videos` 接口调用，不能对话，因此不会出现在模型列表中，即使 Key 为它们映射了其他 ID 也一样。
- VTI 不支持 Claude Code，以及复用其请求体的 Pi Agent 等客户端，详见 VTI 页面上的「客户端兼容性」。

## 用量

用量卡片和 `magpie quota vti` 的内容来自 VTI 的 `/usage`，金额单位为 VTC：

| 窗口             | 内容                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| Weekly / Monthly | 已启用双周期卡的周、月额度：已用（含预扣）/ 发放额度，以及下次恢复时间。有多张卡时按卡名区分，如 `Sonata Weekly` |
| Key limit        | Key 自身有限额时显示：已用 / 限额                                                                                |
| 每个模型         | 该模型当前可用的 VTC（已扣除预扣、受 Key 限额约束）                                                              |

- 只有不限模型、不限金额的 Key 能读到卡的周、月额度；其他 Key 只显示 Key 限额和各模型的可用额度。
- 多个模型可能共用同一张卡，各模型的可用额度不能相加。
- VTI 限制每个账户每分钟最多查询 12 次。超过时这次读取会失败，错误信息中带有 VTI 返回的 Retry-After 秒数。

## 开发

```sh
bun install
bun test             # 单元测试，不访问网络
bun run typecheck    # tsc --noEmit
bun run lint         # Biome 检查；bun run format 自动修复
```

修改代码后，在 magpie 窗口的 Plugins 中把插件关闭再打开即可重新加载；`magpie` 命令行每次都会按目录当前内容加载。在隔离环境中试用（不影响你正在使用的 magpie）的方法见 [magpie 插件文档](https://usemagpie.ai/docs/plugins#test)。

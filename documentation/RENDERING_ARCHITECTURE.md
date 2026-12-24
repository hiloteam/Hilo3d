# Hilo3d 当前渲染架构：Stage、RenderGraph、RHI、Compute 与双后端

> 本文基于当前仓库生产代码整理，描述已经落地的运行时链路，而不是重构规划中的目标状态。

## 结论先行

Hilo3d 当前采用的是“**一套共享渲染前端 + 一个可脚本化 PipelineHost + 一套后端无关的 RenderGraph + 一套 WebGPU 风格的可移植 RHI，以及 WebGPU/WebGL
2 两个具体后端**”架构。普通 raster 继续由两个后端实现；storage、compute 和 GPU-driven
raster 使用同一前端、同一个 Render Graph 与同一个 RHI command scope，但执行能力明确限定为 WebGPU。

它的关键价值不是简单地把 WebGL
API 换成另一组接口，而是把场景遍历、可见性判断、排序与实例化、Pass 组织、资源上传、Shader/Draw 准备、生命周期和恢复都放在共享层；后端只负责把同一份 RHI 资源与命令合同翻译成原生 WebGPU 或 WebGL
2 行为。因此，大多数渲染功能只需实现一次，双后端差异被限制在明确边界内。

![Hilo3d 当前渲染流程](./assets/hilo3d-rendering-pipeline.png)

动态漫反射 GI 作为 `ClusteredForwardPlusPipelineFactory.dynamicGlobalIllumination` 的 opt-in
feature 接入同一生产链路。共享 CPU ray scene 构建相机视锥之外的三角形 BVH，支持刚体、内置 skin/morph
pose、顶点色、真实贴图、alpha-mask 和世界空间 Decal；WebGPU
compute 在固定预算内更新方向性辐照度/距离矩探针，indirect bucket 与 clustered direct
PBR 通过 GLSL→Naga storage raster ABI 消费同一双缓冲结果。与 SSGI 同时开启时，独立双 MRT surface
pass 输出 probe diffuse baseline 与 diffuse reflectance，以 signed
correction 替换重叠贡献。上传 revision、探针索引和更新游标只随有效 submission 提交，设备恢复由 graph
history marker 失效。能力范围、材质排除和完整生命周期见
[`DYNAMIC_GLOBAL_ILLUMINATION.md`](./DYNAMIC_GLOBAL_ILLUMINATION.md)。

材质纹理通过同一 graph/RHI 上传并采样到有界 float RGBA ray atlas，UV
set、transform、encoding 与 channel
mapping 在命中点求值。`Mesh.contributeToGlobalIllumination = false`
显式排除烟雾等不参与实体射线传输的表面，其他资产仍按严格合同验证。材质/三角形/atlas 容量在初始化时由明确上限分配；提交失败不发布新探针或纹理 revision。

分区烘焙漫反射场由共享 PBR 材质绑定，WebGL2 和 WebGPU 共用 std140 描述和 RGBA16F 探针图集。WebGPU 可在同一 Clustered 管线中用滚动 DDGI 更新局部区域。分区切换时只有有效 submission 才推进探针窗口与调度游标。[分区光照合同](./BAKED_CELL_LIGHTING.md)。

## 1. 一帧是怎样完成的

[高斯泼溅](./GAUSSIAN_SPLATTING.md) 位于独立的 WebGPU addon。Forward 和 Clustered
Forward+ 在透明阶段经现有节点扩展记录每个视图的投影、压紧、稳定基数排序和间接绘制。同一视图的多个点云共用一次排序和索引实例绘制。单点云主视图的投影、排序和绘制参数在成功提交后可复用，其他视图使用图内临时缓冲。资源释放或设备恢复时缓存失效，源数据由 CPU
shadow 恢复。普通网格的 PreparedDraw 目标版本同时检查相机的深度约定，确保共享附件格式相同的两个视图在切换标准与反向深度时仍可正确遮挡高斯。

`ClusteredForwardPlusPipelineFactory` 的 `GPUSceneBucket.meshlets`
可显式接入静态刚体几何页。离线工具生成完整 group
LOD 和有界 meshlet；可选资产 addon 负责 HTTP、CPU 页租约和取消，renderer-local
arena 负责 GPU 驻留与每帧页上传。共享 GPU Scene 在固定材质桶内完成 group
LOD 选择、簇裁剪和压紧，顶点拉取继续消费同一 PBR、深度、运动和属性 shader。缺少完整 resident
group 集合或可见容量不足时保留完整普通几何。页表和 revision 只随有效提交发布，标准阴影缓存将驻留几何身份纳入同一失效合同。格式、能力边界和证据见
[`MESHLET_GEOMETRY.md`](./MESHLET_GEOMETRY.md)。

M0 同时支持 DDGI 与方向光虚拟阴影。DDGI 从本帧已暂存的驻留页中选择每个 group 最精细的完整 LOD，形成相机无关的射线几何；缺少任意 group 时使用整个普通 fallback。内部 CPU 快照保留 position/normal/UV0，不修改
`Mesh.geometry`，分配前检查全局 DDGI 三角形预算。虚拟阴影按 shadow
texel 误差选择 LOD，同一 clipmap 的所有物理页保持一致；每页的有界簇列表与主视图、稳定 CSM 列表独立。以上路径仍共享同一材质语义、Render
Graph 及 submission/rollback/recovery 合同。

局部镜面反射通过共享 PBR 环境采样接入，SSR 读取同一 probe specular baseline。
`ReflectionProbePipelineFactory` 使用辅助相机作用域在同一 Render Graph/RHI
submission 内录制六面捕获和 GGX 粗糙度过滤；完整提交后才发布双缓冲结果。辅助视图不推进主相机的时域效果，运行时拥有的捕获目标在资源释放/设备恢复后重建。数量、可见性、材质绑定和时域边界见
[`LOCAL_REFLECTIONS.md`](./LOCAL_REFLECTIONS.md)。

### 1.1 Stage：应用与渲染器之间的入口

`Stage.tick(dt)` 先递归更新场景节点，再按 `Camera.priority` 从低到高组合
`Stage.cameras`。单 Camera 保留 `renderer.render(stage, camera, true)` 快路径；多 Camera 通过一次
`renderer.renderFrame()` 把全部 Camera 记录进同一个 Render Graph/RHI submission。`Stage.camera`
仍是最低优先级主 Camera 的兼容别名。

每个 Camera 独立配置 `visibility`、`clearColor`、`clearDepth` 和
`clearStencil`。共享场景 planner 只收集满足 `(camera.visibility & node.layer) !== 0`
的 Mesh 与 Light；后绘制的 Camera 默认可以 load 前一 Camera 的 color，从而组合 3D 世界与
`Camera2D`/Sprite UI。2D 系统的完整合同见 [`2D_RENDERING.md`](./2D_RENDERING.md)。

后端选择发生在创建阶段，而不是每次渲染时：

- `Stage` 与 `Renderer` 只通过异步 `Stage.create()` / `Renderer.create()` 创建。
- `auto` 策略默认先探测 WebGPU，不支持时选择 WebGL 2；显式 WebGL 2 也使用相同的异步创建边界。
- 显式指定 `webgpu` 不会静默回退。
- `preserveDrawingBuffer`，以及 `alpha: true + premultipliedAlpha: false` 这类 WebGL
  2 专属组合，会让 `auto` 直接选择 WebGL 2。
- Pipeline factory 的静态 requirements 会在探测前完成快照。`storage-buffer`、`storage-texture`、
  `compute-pass`、`indirect-draw`、storage texture format 和 compute/storage
  limits 都会把候选后端限定为 WebGPU；与显式 WebGL 2 或 WebGL
  2 专属 Canvas 选项冲突时，创建阶段直接失败。
- `auto`
  一旦因为上述 requirement 选择 WebGPU，后续 adapter、device、Naga 或 pipeline 初始化失败都不会回退 WebGL
  2。公开的 compute/storage capability 只在实际 WebGPU
  feature、format 与 limit 条件同时满足时为 true；不兼容设备在 runtime 创建前 fail-closed。
- `Renderer.create()` 直接返回初始化完成的
  `SharedRendererDriver`，帧热路径中没有额外 Proxy 或逐调用后端分发。

WebGPU surface 由 backend 在创建时读取
`navigator.gpu.getPreferredCanvasFormat()`，共享 Renderer 使用该后端中立格式配置 surface 和最终 Present
pipeline，避免设备首选 `bgra8unorm` 时产生额外的浏览器展示拷贝。`RenderPipelineColorFormat`
允许 pipeline output 与内部持久 target 保留 backend 选择的 canvas 格式；WebGL 2 surface 保持
`rgba8unorm`。

相关代码：[`Stage.ts`](../src/core/Stage.ts)、[`Renderer.ts`](../src/render/Renderer.ts)、[`RendererFactory.ts`](../src/render/internal/RendererFactory.ts)、[`RenderPipelineBackendSelection.ts`](../src/render/internal/RenderPipelineBackendSelection.ts)。

### 1.2 SharedRendererDriver：两套后端共享一条上层流水线

`SharedRendererDriver` 是生产环境中 WebGPU 与 WebGL 2 共用的 Renderer 前端。一次普通场景渲染会经历：

1. 更新场景世界矩阵和 Camera 的 View-Projection 矩阵。
2. 单次遍历收集 `visible` 且通过当前 Camera layer mask 的 Mesh 与 Light。
3. 进行视锥裁剪，构建不透明、透明和显式 Instancing 队列。
4. 不透明物体按 `renderOrder / material / geometry`
   聚类，再按相机 view-space 前向距离从近到远排列，同深度时保留稳定 identity 顺序。显式实例批以最近成员深度排列，成员也按前向距离排序；距离在规划时缓存，不在 draw 中计算。混合输入先按显示层级和
   `renderOrder` 区分队列，避免不透明项打断透明深度排序；透明项保持从远到近和相邻兼容合批。
5. 规划 Shadow Atlas，并准备 Shadow Pass。
6. 把 Mesh 编译为可复用的 `PreparedDraw`：Pipeline、BindGroup、Vertex/Index
   Buffer、动态状态和 Draw 参数都在执行前准备完毕。
7. 把 Shadow、Main、Transparent、PostProcess、Present 或离屏 RenderTarget
   Pass 加入同一个应用帧 RenderGraph。

方向光阴影在同一 Shadow Atlas/Render Graph/RHI 链路内支持 1–4 级 CSM。默认 `cascadeCount: 1`
保持原单投影行为；启用多级后，共享前端按主 Camera 的 view-space near/far 计算 practical
splits（透视 Camera 由 `cascadeSplitLambda` 在 uniform/logarithmic 间插值，正交 Camera 使用 uniform
splits），用 `cascadeMaxDistance` 限制最远阴影范围，并为每段拟合 Orthographic shadow
Camera。`stabilizeCascades` 默认把投影中心吸附到 atlas tile texel；fragment shader 在 view
depth 上选择 cascade，并在 `cascadeBlend` 区间同时采样相邻两级以隐藏接缝。`shadowStrength` 默认 `1`
保留 PCF 采样的物理可见度，0–4 范围可在 shared
shader 中强化或减弱部分覆盖半影，而不增加 backend 分支。显式 `cameraInfo`
仍服务单级兼容路径，与多级 cascade 组合会在 graph/RHI frame 开始前失败。

Shadow caster 列表在主相机 frustum cull 前由同一次 scene/layer traversal 保留，CPU 与 GPU
caster 共享这份完整输入。自动方向光保持 receiver 的紧凑 XY 与 far plane，只对 light-space
XY 相交的 caster 向光源方向扩展 near plane，避免离屏墙体被 shadow camera 提前裁掉。geometry vertex
data/layout/revision 变化会刷新缓存 position/morph delta bounds；position decode、active
morph 权重和有效 skin
joint 的保守并集覆盖变形姿势，每个 mesh 每次 prepare 只合成一次，避免逐帧三角形扫描。cascade
cadence 复用也检查 caster depth extent。投影变化进入原有内容 cache 的 matrix key，因此 atlas
writes、失败回滚与 device recovery 继续共用已有 submission 合同；显式 `cameraInfo`
的覆盖范围仍由应用决定。Shadow camera 的 committed/cadence 副本同步 depth
mode、稳定投影与 raster/jittered 投影，因此 CPU skin/morph 与 GPU indirect caster 在 reversed
atlas 中始终使用相同深度映射。

LightBlock 为每个方向光保留 4 个稳定的逻辑 matrix/rect slot，Spot 与 Point 的 ABI
base 不随当前 cascade 数变化；物理 atlas 只创建实际启用的 slice，并按各灯光实际申请的宽高或 receiver-driven
slice 尺寸做确定性紧凑打包；等尺寸 slice 保留规则网格。尺寸不变时复用布局，尺寸变化和重排通过原有 layout/allocation
revision 触发必要重绘。投影、texel snapping 和 LightBlock map
size 使用各自 slice 尺寸，其他灯光的最大尺寸不会改变本灯光投影。这样运行时从 4 级改为 2 级不会改变其他灯光的 shader 索引，也不需要 backend 分支。扩展后的 LightBlock 为 16,288
bytes，仍低于 WebGL 2 保证的 16,384-byte minimum uniform-block
capacity；WebGPU 使用相同 std140 布局和 GLSL→Naga→WGSL 产物。

Shadow Atlas 现在还包含首版 S0 内容缓存。共享层按 atlas allocation、slice placement、light
view-projection，以及 caster identity、transform、geometry revision、stream layout/data、UV
decode、material/texture revision 和 skin/morph deformation（包括相同权重下的 active
target 重映射）做精确快照；不使用可能碰撞的 hash。静态 slice 在后续有效帧中不再记录 Shadow
Pass。内容缓存与 CPU depth preparation 使用同一保守 bounds 合同按 slice 视锥裁剪；position
decode、skin/morph 和镜像/非均匀缩放都包含在内，离屏 caster 仍来自完整 scene/layer
traversal。自定义或 procedural vertex path，以及
`frustumTest: false`，保留不裁剪路径。caster 从 slice 进出时通过前后成员快照失效，不能留下旧影。脏 slice 通过同一 GLSL→Naga→WGSL/RHI 路径的 depth-only
fullscreen triangle 在 viewport/scissor 内局部清理，Render Pass 使用 `load`
保留其他 tile，避免整张 atlas clear 破坏缓存。内容 revision 只在有效 submission 后提交，graph
build/prepare/execute 失败会回滚并在下一帧重试；atlas resize、detach、资源释放和 device/context
recovery 都会明确失效。Clustered GPU Scene 中的 rigid caster 由 compute 按 shadow
slice 裁剪并写入固定 bucket indirect draw；不满足 GPU Scene 合同的 caster 仍走共享 CPU depth
path。high-end profile 依据 receiver 覆盖缩放 local
light 与远级联分辨率，以 1/2/4/8 帧 cadence 更新 CSM，并由确定性 slice/page
budget 延后 caster-only 失效。可调度 slice 优先更新上次成功更新最久的项，同龄时再按 receiver 优先级排序，避免持续动画使低优先级面长期饥饿；只有完整 page
update 的有效提交会推进该时间，页延后和失败回滚不消耗轮次。持续 mandatory
work 耗尽预算时，每次调度至多强制更新一个已超期的 caster slice，并在 page 层同步放行；因此两个 soft
budget 都不能造成永久饥饿。每个 slice 再拆为 128 像素固定物理页；同帧相邻 dirty 页先合并为 scissor 矩形再重绘，完整 slice 因此只重复录制一次 caster 队列。预算可以延后整个 caster-only
slice，但一旦选中就原子更新该 slice 的全部旧 revision 页，必要时允许越过软 page
budget，避免连续运动时新旧姿势混合。`Renderer`/`Stage` 的 `shadowUpdateMode` 默认是
`paged`；纯动画展示等全动态场景可设为 `full`，让本帧已调度的全部 slice 跳过 page
budget 延后。页 revision、residency 和失败回滚均在有效 submission 后提交。注册 `RendererDiagnostics`
后，`caches.shadowAtlas` 提供累计hit/miss/replacement/live-slice，`frame.shadow*` 提供 slice/page
request、update、defer、resident 和 overflow 观测。

WebGPU high-end `ClusteredForwardPlusPipelineFactory` 还提供显式 opt-in 的
`virtualShadows`。这条方向光路径从上一提交帧的 Hi-Z depth 在 compute 中重建 receiver world
position，以 atomic
bitset 生成和去重逻辑页请求，再按 light/clipmap/page 的确定顺序扫描；CPU 不读取请求、页数或 indirect 参数。GPU 分配器把逻辑页任意 remap 到有界 physical
depth atlas，优先复用 exact identity，否则按 last-used frame 驱逐最旧的未选物理页；dirty 页在 update
budget 不足时保留 pending 状态且不发布 stale page-table entry。随后按物理页进行 caster cull、bucket
prefix/compact，并用固定上限的 GPU-authored indirect clear/depth draw 更新 atlas。

Meshlet caster 在共享 page
cull 与 prefix/compact 之间接入，完整对象的簇容量不足时保留普通几何 draw。每个 meshlet
bucket 额外分配 `12 * maxVisibleMeshlets * physicalPageCount`
字节的每页可见表及有界 indirect/offset 记录；这些资源进入设备限制规划和
`allocatedBytes`。物理页 selected-object
stride 使用配置的对象容量；显式 visible-offset 已承担寻址，因此 indirect `firstInstance`
保持零，避免重复偏移。Shadow texel LOD 不依赖主相机的可见簇列表。

虚拟 atlas 的物理行号与页内 UV 均保持 top-left；写入时共享 helper 将该坐标直接映射到物理页的 raster 区域。采样先显式完成本路径的 atlas
→ projected-attachment 坐标转换 `(u, 1 - v)`，随后且仅随后调用一次
`hiloRenderTargetUV()`。这是有 shader 注释和
[非对称双后端 fixture](../test/spec/renderer/VirtualShadowAtlasSampling.test.ts)
覆盖的局部 attachment 坐标例外，不改变普通 engine-managed
texture 的 top-left 合同。fixture 分别检查不相邻的物理行和不同页内 V，避免上下对称图案掩盖行翻转。

方向光作者设置的 `minBias`/`maxBias` 仍以当前 stable CSM
cascade 的深度单位解释。虚拟 clipmap 采样前，先将 virtual world-space Z-row 乘以已有的
`mat3(inverseView)`，与所选 CSM view-to-shadow Z-row 放在同一 view
basis 中，再按两者长度比转换 bias 并应用 standard/reversed-depth 符号。这也覆盖带 scale/shear 的 Camera，且不新增矩阵求逆。不同 near/far 深度跨度不会因此放大同一偏移并吞掉浅接收面的阴影；无需修改公开的 light
bias 值。

方向光使用 camera-centered、texel/page-snapped
clipmap；默认四级，每级覆盖宽度倍增。页 identity 包含 light/map、绝对页坐标与提交感知 epoch，光方向、沿光线方向的 snapped
depth slab、投影深度范围（包括 Camera far）或 depth mode、caster
transform/material/coverage 或 geometry bounds 变化都会精确或保守失效。page
table 使用 renderer-owned 双缓冲 history，physical residency 使用双 `StorageBuffer`；两者和 clipmap
epoch 只在 `frameSubmitted()` 后轮换，graph/prepare/execute 失败保留上一提交状态，device
recovery 通过无效 history 清空 residency 并重建 atlas。缺页和 deferred dirty 页回退到同帧 stable
CSM，不解释为“无遮挡”。

首版虚拟路径只覆盖 GPU Scene rigid opaque/alpha-mask caster 与 Clustered GPU Scene
receiver；出现 skin、morph、direct/fallback 等非虚拟 caster 时，该帧方向光继续完整使用 shared stable
atlas。Spot/Point 与 WebGL 2 也始终保持 shared
atlas 路径。这是明确的渐进边界，不建立第二套后端 shader 树或 CPU page-request fallback。

Sprite 仍是 Mesh：共享单位 quad、按 atlas Texture 共享 SpriteMaterial，先按 Node 级
`sortingLayer / zIndex / stable scene traversal` 确定显示顺序，再仅对相邻兼容项合批，并把 UV
rect、size/anchor、tint 与 transform 编译成 portable instance batch。WebGL 2 使用 instance vertex
stream，WebGPU 使用固定 InstanceBlock 加 Sprite instance
stream；没有 2D 专用 backend 或第二套 shader 树。普通 Forward 与离屏路径也消费同一份 direct/instance-batch
ordered item list；透明 batch 只能合并深度排序后相邻的兼容项，不能跨 direct draw、`renderOrder`
或 blending 顺序移动。

普通前向渲染至少包含 Main Pass；存在透明物体时增加 Transparent
Pass；存在投影灯光时在它们之前加入 Shadow
Pass。后处理、显式 Present、离屏渲染和 Readback 也通过同一 RenderGraph 组合，而不是绕过 RHI 走后端私有流程。

相关代码：[`SharedRendererDriver.ts`](../src/render/internal/SharedRendererDriver.ts)、[`RenderGraphFramePlan.ts`](../src/render/RenderGraphFramePlan.ts)、[`RenderList.ts`](../src/render/RenderList.ts)、[`MeshDrawListPlanner.ts`](../src/render/renderer/MeshDrawListPlanner.ts)、[`ForwardRenderer.ts`](../src/render/renderer/ForwardRenderer.ts)。

GPU Scene 的已提交对象记录保存实际世界矩阵、材质桶和可见层。静止对象可参与 previous-frame
Hi-Z。移动刚体或改变其可见层时，共享前端把旧包围体投影到 32×32 的屏幕分块，普通物体和 meshlet 剔除都跳过与受影响区域相交的深度查询。相机切换、删除或无法证明旧边界时保守失效整帧历史。刚体几何按源流和 vertex/index 用途共享分配与恢复配方。零局部光帧仅写空的有效 cluster
grid 和统计，有光时 prefix finalize 初始化实际分配的 index 范围。

### 1.2.1 材质前端与语义 Pass

`PBRMaterial.decals` 在同一 surface
evaluator 中处理最多八个 atlas 世界投影，颜色、法线、粗糙度同时进入 PBR 和 material-attributes。镜像/非均匀缩放保持投影切线方向；共享 motion
participation 按 mesh 和 renderer 跟踪 projector/atlas
revision，内容变化时拒绝整个 receiver 的旧 history，成功提交后恢复静态累积；失败帧不消费变化。替换材质同样通过提交感知 material
identity 使 history 失效。完整约束见 [`PBR_DECALS.md`](./PBR_DECALS.md)。

透明合成显式区分 sorted
alpha、additive、transmission 与 weighted-blended。后者需要材质和 pipeline 双重 opt-in，以共享 GLSL 的 accumulation/revealage 两个单附件 pass 合成到线性 HDR。它在 opaque
TAA/TAAU 之后、sorted/refraction 之前执行；resolve 后的透明绘制使用独立稳定相机快照和匹配的 output-resolution
opaque depth，不再随 opaque jitter 移位或把透明运动写回 opaque history。没有可见 weighted
mesh 时不分配 weighted 专用附件；近似范围、像素预算和恢复见 [`TRANSPARENCY.md`](./TRANSPARENCY.md)。

`Mesh.material` 引用 `MaterialInstance`。实例持有不可变
`MaterialDefinition`，Definition 固定 family、Shader topology、static features、texture-slot
schema、语义 role 与 pipeline state；实例只保存运行时参数、per-slot
texture/UV/transform/encoding/channel、stable material
ID 和数据 revision。参数变化不改变 Definition 或 Shader resource
layout，需要改变 topology 时构造另一个材质实例。

Render Pipeline 请求 `forward`、`depth-only`、`shadow-caster`、`motion-vector`、
`material-attributes` 或 `picking` role，材质不拥有 graph pass 顺序。Shadow Atlas 直接编译
`shadow-caster`，不创建 proxy material；role 缺失或 target output 不匹配会在 RHI
frame 前失败。内置 Basic/PBR/Geometry 的 `motion-vector` pass 接受 single-sample `rgba16float`
target，并可在 location 1 同时写 single-sample `r8unorm` authored reactive mask：motion
XY 是 current-to-previous UV velocity，Z 是 expected previous `log2(1 + viewDepth)`，W 是 current
`log2(1 + viewDepth)`。它复用 current/previous camera、model、instance、skin、morph 与 coverage
ABI；首次出现、显隐/提交间断或任一 transform history 失效时写 invalid history
marker，不能消费陈旧 pose；reactive 值来自材质的 `temporalReactiveFactor`（0–1）。内置
`material-attributes` pass 默认接受一个 single-sample `rgba8unorm`，输出映射到 `[0, 1]`
的 octahedral view normal、perceptual roughness、7-bit metallic 与 reflection receiver
flag；SSR 启用时扩展两个 matching HDR MRT（优先 `rg11b10ufloat`，否则
`rgba16float`），额外输出 view-dependent reflection response 和 forward environment/probe specular
baseline。portable Forward GTAO 与 Clustered Hi-Z
SSR/GTAO/SSGI 按需消费它。GTAO 以相同 attributes 和 logarithmic motion depth 执行 horizon
visible-arc integral、bent-normal moment、closest-depth/variance-clipped temporal rejection、joint
depth/normal filter 与 bilateral upsample；full-resolution result 再以 multi-bounce
diffuse 和 bent-cone specular
visibility 进入 PBR。SSGI 在 opaque 后复用或生成 attributes/motion，执行随机 view-space diffuse ray
trace、YCoCg variance-clipped temporal resolve、depth/normal/luminance-aware a-trous
filter、bilateral upsample 与线性 HDR 合成；SSR 以 response-aware tile mask 和 coherent
compaction 生成受单维 65,535 上限约束的二维间接 dispatch，执行低粗糙度确定性镜面与每帧四条 32-phase
rotated low-discrepancy visible-GGX Hi-Z trace，区分 valid/uncertain/backface
hit，以 receiver 和 reflection-hit 两端的 motion/depth/material response/packed identity
continuity、reactive mask、YCoCg variance、firefly clamp 和 sample count 约束 temporal
history，再用 confidence reconstruction、roughness-adaptive stability 与有界 residual-coverage
cleanup 三级 filter 加 full-resolution bilateral resolve 完成 hole fill，并通过 additive
delta 原位替换已有 fallback specular；ordinary Forward reflection MRT 与主 PBR 共享 GTAO
visibility 和 iridescence 参数。未启用对应 effect 时不创建 attribute、AO/GI/filter
target、history 或 fallback pass。

portable material UBO 分为 528-byte `MaterialBlock` 与 2,240-byte
`MaterialTextureBlock`，二者按最终 std140 bytes 独立更新。WebGPU material group 的 binding
0/1 对应这两个 block，sampled texture/sampler 从 binding 2 开始；WebGL2 使用同一固定 block
registry。attribute、uniform、texture 和 built-in
slot 使用公开的类型化 semantic 常量，不以任意字符串作为公共绑定合同。完整设计、breaking
changes 与 GPU material database 路线见 [`MATERIAL_SYSTEM.md`](./MATERIAL_SYSTEM.md)。

WebGPU high-end 路径复用 renderer-local `SharedMaterialRecordDatabase`。数据库按 material
identity 去重，保留公共 `materialId` 并分配按 family/layout 分类的 dense
handle；`MaterialInstance.revision` 驱动 record 重打包，相邻 dirty record 合并上传。staged
revision 和 texture-slot dirtiness 只在成功 submission 后提交，失败帧重试；renderer-owned
`cpu-shadow` buffer 在 device recovery 后重建而不替换材质或 handle identity。首个
`builtin-pbr-storage-v5` record 由 GPU Scene 与 clustered indirect draw 共享；除 surface
scalar 外，它为 compact record 支持的 8 个基础 PBR texture slot 保存独立 UV matrix、UV
set、encoding、presence 与 channel mapping，并在 surface record 的保留分量保存 authored reactive
factor。该布局不是 portable UBO 的全部 28 槽；精确集合与 704-byte 大小见
[材质合同](./MATERIAL_SYSTEM.md)。logical geometry bucket 与 material
handle 在对象 record 中保持为两个独立字段。

### 1.3 RenderPipelineHost：统一的可脚本化编排

[户外渲染](./OUTDOOR_RENDERING.md) 复用 Forward 和 HDR 后处理。可选的 `recordViews()`
在主视图剔除前用独立相机记录水面倒影。水面在时域重建及稳定透明深度之后、折射快照之前的
`opaque-composite`
阶段写出线性颜色与深度。镜头在透明物体之后、Bloom 之前读取颜色、深度和按需生成的运动向量。所有参数和附件仍由同一 Render
Graph、提交事务与 RHI 管理。风动的保守位移同时进入主相机视锥和阴影投射物边界。

MAT1 的 sheen 与薄片漫透使用同一共享 PBR/BRDF 与纹理槽 ABI。Profile
SSS 由显式开启的 pipeline 在 opaque 后重录 `subsurface`
语义通道，提取漫反射、profile 与法线/深度，执行两轴有界扩散，再用差值替换原漫反射；高光和自发光保持原值，TAA 与显示变换随后执行。关闭或没有可见参与者时不录制 SSS 中间附件。固定 GPU
Scene bucket 不接纳新增拓扑，兼容内容使用 Clustered direct 路径。预算、材质限制和恢复合同见
[MAT1 surfaces](./MAT1_SURFACES.md)。

每个 Renderer 拥有一个 `RenderPipelineHost` 和一个 renderer-local `RenderPipeline`
runtime。创建时未传 `renderPipeline` 时也由进程级 `ForwardRenderPipelineFactory`
为该 Renderer 创建独立 runtime；默认 Forward 与显式 factory 使用同一个同步 `record()`
边界和 frame-scoped `RenderPipelineContext`，不存在绕过 Render Graph/RHI 的 direct recorder：

- `cull()` 与 `createRendererList()` 复用 shared renderer 的场景收集、排序、instancing 和 mesh
  processor；
- `prepareScene()` 只更新 scene world matrix 与 active camera，不构造 CPU render list；GPU-driven
  pipeline 可先完成一次自有 scene collection，仅在确有 compatibility mesh 时再调用一次 `cull()`；
- `recordShadows()` 复用同一 Shadow Atlas、LightBlock、resource owner 和恢复链路；
- `ScriptableRenderGraph` 可创建 transient texture/buffer，导入 output、RenderTarget、renderer-owned
  `StorageBuffer` 和 sampled engine `Texture`，获取 recovery-aware persistent target、按 stable
  key 释放单个 persistent target，并添加 scene/fullscreen/copy/compute/GPU-driven pass；单 key
  release 仅在有效 submission 后提交，失败帧会回滚；
- graph buffer 的 storage、vertex、index、copy、indirect、read-write 和 clear access 都在 `setup`
  显式声明。资源 usage 由存活 pass 汇总，imported `StorageBuffer` 必须提供 usage
  superset；copy/clear source、destination 和 byte range 在 RHI frame 开始前验证；
- sampled 与 copy usage 分离；copy 在 setup 声明确切 source/destination pair，并在
  `queue.beginFrame()` 前用实际 RHI texture descriptor 完成验证；
- fullscreen 输入使用固定线性 sampler，因此 capability 明确区分 sampleable 与 `filterable-sampled`；
- fullscreen bind-group descriptor/entry 使用高水位复用，但绑定 graph-transient view 的 native bind
  group 保持 frame lifetime，并由 submission fence 后确定性销毁；
- compute、GPU-driven 与 fullscreen 的 prepare 只 enlist 共享 buffer/texture/resource-use
  transaction，不重复刷新 scene
  matrix、camera、LightManager 或内置语义块；renderer-list、shadow 和普通 mesh
  pass 首次出现时才激活完整 scene semantics，后续相机/viewport pass 继续用 `beginContextPass()`
  切换语义而不重启资源事务；
- pipeline invocation 与 feature/setup/prepare/execute callback 的公开 facade 都绑定不可复用 lease
  shell；内部高水位 storage 可跨帧复用，但旧引用不会在后续 callback 重新有效。各阶段必须同步，返回 Promise-like 或在回调外使用 context/handle 会中止并回滚整帧；
- renderer-list 的 Mesh `beforeRender` 在首个声明该 Mesh 的 list 准备 draw
  snapshot 前触发，保证矩阵、材质和 UBO 修改作用于当前帧；Mesh `afterRender` 与公共 face
  count 以 execute 中实际 draw 为准，被 graph
  culling 删除或条件跳过的 list 不产生成功事件/face，重复 depth/override/color
  draw 不重复累计公共 face；
- 每个 scriptable invocation 开始时先解除上一 invocation 的 shadow scene binding，省略
  `recordShadows()` 不会复活旧 atlas/LightBlock；
- factory 可异步创建 runtime，但每个 Renderer 必须获得独立 runtime；同一个 runtime 不能附着到两个 Renderer。

Factory 的 `invocationPolicy` 声明相机类型和每 application frame 的调用次数上限：
`cameraType: 'any' | 'perspective'`，`maxInvocationsPerFrame: number | null`，其中 `null`
表示不设置次数上限。省略整个 policy 的自定义 factory 保持任意相机、多次调用的默认合同。
`ForwardRenderPipelineFactory` 显式声明该默认值，`PostProcessRenderPipelineFactory` 透传它；
`ClusteredForwardPlusPipelineFactory` 声明 `perspective` 和
`1`。policy 在异步创建前完成校验与冻结，Host 在创建 invocation context、触发 scene
callback 和调用 runtime 之前检查；surface 与 RenderTarget 调用共享同一预算。违规会使整个 application
frame 失效，即使应用捕获错误也不能提交之前录制的部分图，下一帧重新计数。这是现有调用能力的公开声明，不表示 Clustered 已支持多相机 history 或多视图渲染。Clustered
runtime 自身仍保留相机类型与同帧重复调用检查，保证现有自定义 factory 装饰器及直接组合 runtime 调用不会绕过限制。

SRP 内部职责分为三个模块：
[`ScriptableRenderPipelineContext.ts`](../src/render/internal/ScriptableRenderPipelineContext.ts)
负责 invocation、资源句柄、culling/list 与图编排；
[`ScriptableRenderPipelineResources.ts`](../src/render/internal/ScriptableRenderPipelineResources.ts)
负责 persistent target/history、提交事务、frame bind group 与恢复所有权；
[`ScriptableRenderPassExecution.ts`](../src/render/internal/ScriptableRenderPassExecution.ts)
负责 pass
storage、setup/prepare/execute 的独立 lease、draw/copy/compute 准备及受限命令执行。共享类型和纯校验位于独立叶模块，执行模块只通过 type-only
import 引用上下文合同。

内置 Scene、Fullscreen、Compute 和 GPU-driven pass 在构造时注册类型化的内部 preparation
adapter。完成用户 `setup()` 后，执行模块通过单次注册表查找接入对应的资源准备，不再逐项 `instanceof`
识别内置 Pass 类。普通自定义 pass 继续使用公开的受限命令 facade；adapter 注册表不从包入口导出，不增加 native/RHI 逃逸接口。注册发生在 Pass 创建时，帧内不创建 adapter 或逐 draw 分派对象。

execute 的独立 lease
token 与命令 facade 在存活 Pass 的 prepare 中创建，execute 只激活一次并在退出时失效。Forward 在 runtime 创建时捕获可选 requirement、scale 和 notification
hook，逐帧只遍历实际存在的 callback；动态值仍由 callback 每帧计算。提交、丢弃和销毁通知会完成全部 owner，再聚合错误；timeline
observer 保留 Promise 错误上报能力。异步 factory 的创建方法在该次初始化结束后失效，迟到结果不会复活已销毁的 Host。

persistent
target/history 只对本帧 acquire/release 的状态做事务收尾；同一 key 在一帧内固定 descriptor，失败的旧 history 释放保留所有权供重试。纹理 view 缓存按实际 physical
parent 复用，每次访问仍累计 parent usage，MSAA attachment 与 resolve 不共享 view。具体合同见
[SRP](./SCRIPTABLE_RENDER_PIPELINE.md)。

带 feature 的 `ForwardRenderPipelineFactory` 在构造时快照配置并合并静态 capabilities/limits/format
requirements；每个 feature 配置在 Renderer 创建时产生独立且只能附着一次的 runtime。feature
context 暴露内置 forward/shadow 共用的 `cullingResults`，因此附加 Scene
Pass 无需重新 cull，也不会与 Shadow Atlas 的场景 identity 分叉。feature 声明需要采样 scene
color/depth 时创建对应中间资源；其中 scene color 使用公共 fullscreen 线性采样 ABI，因此要求
`filterable-sampled` format。默认 factory 也通过同一 Render Graph 路径把 surface scene
color 保留在 renderer-owned linear composition target，到最终 output
pass 才执行一次准确的 linear-to-sRGB transfer。多相机的 surface
`load`、透明混合和共享 depth/stencil 都继续作用于该线性 composition target，不采样 presentation
surface。持久 composition target 固定为 single-sample；单相机 MSAA 使用 transient
attachment 并 resolve 到该目标，多相机 stack 则统一 single-sample，避免跨 Camera 加载已 resolve 的多采样内容。离屏 RenderTarget 不隐式套用 display
transfer。

内置 HDR 组合由 `PostProcessRenderPipelineFactory` 提供：attachment-zero scene color 使用
`rgba16float`，opaque queue 完成后由 graph `TextureCopyPass` 捕获 opaque scene
texture，再把该 texture 作为 pass-global binding 交给 transparent PBR transmission/volume draw。可选
`GroundTruthAmbientOcclusion` 在 opaque 前复用共享 culling，记录 depth、material
attributes 与 motion/log-depth，随后执行 rotated horizon search、submission-aware temporal
resolve、两级 joint bilateral filter 和 bounded bilateral upsample。horizon
search 使用 view-relative 双侧 horizon 与 projected-normal analytic visible-arc
integral，并显式支持普通、reversed 和 logarithmic depth；per-Camera
pass/UBO/history 状态互相隔离。full-resolution bent-normal/visibility/multi-bounce
strength 通过 pass-global binding 只进入 opaque PBR 的 ambient/IBL；普通 Forward 的同一 portable
raster 实现覆盖 WebGPU/WebGL 2，完整合同见
[`GROUND_TRUTH_AMBIENT_OCCLUSION.md`](./GROUND_TRUTH_AMBIENT_OCCLUSION.md)。可选 `TemporalAA`
在 opaque 后记录 `rgba16float` motion/log-depth，并用 `rgba16float` 双缓冲 color history 和
`r32float` 双缓冲 log-view-depth history 完成 reprojection、relative-depth disocclusion、YCoCg
variance clipping 与 reactive resolve。motion pass 的第二个 `r8unorm` MRT 保存
`MaterialInstance.temporalReactiveFactor`，resolve 对它执行 3×3 conservative
dilation，并与亮度 heuristic 取最大值抑制不稳定 shading 的 history。默认 `renderScale=1`
是原生分辨率 TAA；固定或动态 0.5–1 的 sub-native scale 会同步缩放 opaque
color/depth/motion、Hi-Z 与 cluster viewport，用 Catmull-Rom 重建当前帧，并写 output-resolution
color/depth history、resolved color 和供后续 scene pass 使用的 full-resolution depth。resolved
opaque color 随后接受 transparent/transmission composition。存在后续透明或 GPU
contribution 时，共享管线重建稳定栅格的 output-resolution opaque
depth，并用缓存的无 jitter 相机快照记录透明与粒子组合；原相机、culling、shadow 和 opaque motion
history 保持独立。Clustered GPU Scene 复用 compact/indirect depth 列表与小型稳定 frame-buffer
copy，普通 receiver 复用 depth-only role。透明内容不再向 opaque
reactive/motion 写入，也不通过短 history 复活已经移除的颜色；opaque/masked
particle 仍保守拒绝缺失的历史信息。UI 始终留在全部时域 resolve 之后。Clustered Forward+ opt-in
TAA 时把 GPU Scene motion 融入 depth prepass，以前一已提交帧的 visibility
buffer 拒绝重现物体的陈旧 history；fallback opaque/masked 在 opaque resolve 前补写同一 motion
target。`dynamicResolution` 仅在 WebGPU `timestamp-query` 可用时创建：控制器异步消费逐 Graph pass
GPU 时间，使用 EWMA、迟滞、量化步进、warmup 与 settling window，在声明的 min/max 内调整 scene
scale；比例变化会失效 TAA、Hi-Z、SSR、SSGI/GTAO、volumetric 与 atmosphere/cloud 的尺寸相关 history，但 UI/透明合成和最终 output 保持原生分辨率。之后
`Bloom` 在 tone mapping 前记录 soft-knee/Karis prefilter、13-tap downsample pyramid、tent
upsample 与线性 composite；`ColorUber` 最后统一完成 grading、tone
mapping、linear-to-sRGB 与 dithering，并把输出编码标记为 `srgb`，避免 surface output
pass 重复转换。float scene target 会选择 linear-output material
variant，禁止材质 shader 提前执行 gamma encode 或旧的局部 tone mapping。完整颜色与材质合同见
[`PBR_AND_POST_PROCESSING.md`](./PBR_AND_POST_PROCESSING.md)。

scriptable output 同时暴露只读、后端无关的 color/depth/stencil load/store/clear
policy。带 feature 的 Forward pipeline 把该 policy 分配到首个和末个 Scene
Pass；中间队列 Pass 强制 store/load 以保持内容。当 filterable sampled scene
color 需要中间纹理且 output 选择 `load`
时，先把旧 output 搬入中间纹理；若中间 color 无法无损搬运 multisample/non-filterable 内容，则在 RHI
frame 开始前明确失败。scene color sampling 只允许在 opaque writer 之后。内置
`ForwardRenderPipelineFeature.requirements.sampledDepth` 会创建 single-sample、sampleable
depth；公共 fullscreen ABI 对普通 depth `sampler2D` 自动选择 non-filtering sampler，并在 WebGPU
lowering 中专门化为 numeric depth texture。comparison
sampling 仍要求显式 comparison 合同。场景内容决定是否采样深度的 feature 可通过 runtime
`requiresSampledDepth(context)`
在 attachment 分配前逐帧升级该要求；静态 requirements 仍负责创建阶段的 backend/capability gate。

WebGPU high-end profile 现在提供公开的
`ClusteredForwardPlusPipelineFactory`。应用注册稳定的 geometry/material/LOD
bucket 后，runtime 在创建阶段通过 `RenderPipelineCreateContext.createStorageBuffer()`
建立 renderer-owned object、geometry、light、visible、indirect、cluster 和 diagnostics
database，并通过共享 `SharedMaterialRecordDatabase` 建立去重的 PBR material
record；帧内 dirty 数据必须通过 `RenderPipelineContext.writeStorageBuffer()` 在 graph
import 前提交。注册的不透明普通 `Mesh` 仍使用共享 Scene 遍历和矩阵更新，但不创建 CPU renderer
list 或 `PreparedDraw`：compute 完成 frustum/previous-Hi-Z cull、projected-radius LOD、bucket
compact 和 indirect arguments，随后同一 Render Graph 记录 depth、current Hi-Z、3D cluster
allocator、storage-aware GGX PBR、HDR Bloom 与 ACES display。可选 `groundTruthAmbientOcclusion`
复用 GPU Scene material attributes 与 fused
motion/depth，要求同时启用 TemporalAA 以共享 camera-cut/history validity；horizon/temporal/filter
controller 与普通 Forward 相同。可选 `screenSpaceReflections` 在 opaque 后构建 HDR radiance
cone、使用 current RG32F min/max Hi-Z hierarchical trace，经过 motion/depth temporal
rejection 后在线性 HDR 合成。可选 `volumetricLighting` 随后让 local-light
cluster 覆盖完整相机体积，把 directional/point/spot light、height fog 与 sphere/box local
fog 注入 tiled froxel atlas。投影灯光从同帧 shared
atlas 读取 CSM/spot/point 深度遮挡，使用 canonical frame matrix/rect ABI、tile-clamped 9-tap
PCF 和 standard/reversed depth comparison；注入 pass 声明实际 atlas 的 sampled
dependency。世界空间光照、局部介质或 atlas
page 更新会硬拒绝旧体积 history，比较快照只在有效 submission 后提交。每个 froxel
column 只做一次 cumulative radiative integration，再以 opaque
depth 常数次重建 radiance/transmittance，经 previous-view reprojection 与 depth/reactive temporal
resolve 后，以 `scene * transmittance + scattering`
在线性 HDR 合成。SSGI、SSR 与体积光都在 TAA/TAAU 和 transparent 之前完成；完整合同见
[`SCREEN_SPACE_REFLECTIONS.md`](./SCREEN_SPACE_REFLECTIONS.md) 与
[`VOLUMETRIC_LIGHTING.md`](./VOLUMETRIC_LIGHTING.md)。WebGPU 不支持 multi-draw-indirect-count，因此 runtime 对每个固定 LOD
bucket 发一个 indirect draw，GPU 为不可见 bucket 写零 instance count；这些 bucket
draw 在共享层分别合并到一个 depth render pass 和一个 color render
pass，仍可逐 draw 切换 pipeline、bind group、vertex/index
buffer，但不再为每个 bucket 重开 attachment。可见对象先写 selected-bucket table，再通过 bucket
prefix 产生连续 range offset，最终压缩到一份与 `maxObjects` 同阶的 visible table，不再按 object ×
physical-bucket 放大。所有 indexed-indirect command 的 `firstInstance` 保持为零；每个 bucket
draw 通过 256-byte 对齐的只读 storage range 取得自己的 compact base，再与本地 `gl_InstanceIndex`
相加，因此 baseline 不依赖 WebGPU 可选的 `indirect-first-instance` feature。Hi-Z 对 standard
depth 的 RG32F Hi-Z 同时保存区块 `min/max`；previous-frame occlusion 对 standard 读取最远值
`max`、对 reversed 读取最远值 `min`，SSR 读取完整区间。Previous-frame Hi-Z 和 current-frame SSR
pyramid 都在 ordinary Forward opaque 的 `depth-only` fallback prepass 之后构建，因此未进入 GPU Scene
bucket 的 layered PBR、alpha-mask 和其他兼容对象也拥有可追踪深度。Previous-frame
occlusion 同时读取已提交的 previous
view/projection/depth 参数，不把上一帧 VP 与当前帧投影约定混用。颜色阶段 load 深度预通过结果，物体 record 携带 model
basis 的 inverse-transpose normal matrix，因此 non-uniform scale 不改变法线方向。depth
prepass 与 color pass 通过同一段 byte-identical clip-space transform 计算
`gl_Position`，避免相机移动时跨 shader 浮点舍入差异被 reversed-depth
test 放大成缺面。相机的 view-projection 或 depth 参数相对已提交帧发生变化时，runtime 会暂时关闭一帧 previous-frame
Hi-Z 遮挡判定以避免视角移动造成 disocclusion 误剔除，同时仍生成当帧 pyramid，使静止后的下一帧即可恢复遮挡剔除。对象只有在 transform 和 bounds
revision 都相对提交帧稳定时才允许使用 previous-frame Hi-Z；动态对象至少跳过一帧。logical
bucket 的 bounds 是 base geometry 与全部 LOD geometry 的保守 union，并在 position
revision 变化时刷新。静止帧从包围球最近深度和 view-space 包围立方体的八个角计算保守的屏幕投影，避免偏离画面中心时低估范围；半分辨率 history 按工厂声明的最大 viewport 专门化，最多 13 级覆盖允许的 8192-pixel
viewport。GPU Scene 的 frustum 阶段使用 view-space side
plane 的完整法线长度计算球体半径，不以 projection scale 近似斜平面距离；`Mesh.frustumTest = false`
与普通 renderer list 一样关闭该 mesh 的视锥剔除。普通 Forward PBR 与 clustered storage variant 共用
`pbr_surface.glsl` 和 `pbr_brdf.glsl`；后者只把 light provider 换成 cluster
grid/list，不复制材质模型。GPU Scene geometry database 可携带 UV0/UV1 与对应 tangent stream，sampled
engine `Texture` 通过 graph import 复用 renderer 的上传、恢复与 submission 生命周期。

Clustered 收集对象时也检查节点是否声明了
`RENDER_NODE_EXTENSION`。如果本次视图覆盖了整棵树、没有候选插件节点，也没有需要额外剔除的直接绘制或阴影，后续阶段就能省去查找 GPU 插件的重复遍历。存在插件、未访问的隐藏子树或 renderer
list 时仍实时查找，以支持离屏模拟和 `beforeRender`
中新加入的插件。每次调用都会重新判断，插件的逐视图准备和提交/回滚回调保留原有顺序。

pipeline runtime 的 `frameSubmitted()` / `frameDiscarded()` 是 CPU-side temporal
state 的事务边界；current/previous object/camera transform 只在 RHI
submission 已存在后提交，录制或提交前失败则丢弃 staged revision。当前 factory 限定 single-sample
perspective camera；固定 indirect bucket 限于 opaque/alpha-mask、unskinned、indexed triangle
PBR；GPU fast path 接受 scalar
factor 以及 base-color/metallic/roughness/combined-MR/occlusion/emission/normal 2D
map，支持每纹理槽独立的 UV0/UV1、UV transform、encoding、channel 与 sampler
mutation；alpha-mask 的 depth、motion、material-attributes 与 color pass 共用 base-color/opacity
coverage 语义。符合内置 PBR 合同的 skin/morph 与完整 layered glTF opaque 通过 GPU Scene
object/material record 进入 clustered direct storage
lane；整个透明队列均兼容时，按全局 back-to-front 顺序进入同一 clustered-native light
list。Transmission、自定义材质或粒子与透明 Mesh 混排时整条透明队列 fail
closed，避免跨 native/compatibility
pass 改写排序。未注册 mesh、对象容量 overflow，以及注册 bucket 在运行时发生的不兼容 material/geometry/raster-state
replacement 会在同一帧迁移到共享 Forward compatibility path；恢复兼容后可重新进入 GPU
Scene。fallback 使用显式 mesh identity
exclusion 避免重复绘制，按 opaque/transparent 分开排序并复用共享 shadow 录制。compatibility
opaque/transparent 与 GPU Scene color 都写同一 linear `rgba16float` scene
color/depth；transmission 读取 HDR opaque copy，最后统一经过 separable horizontal/vertical
Bloom 与一次 ACES display；`bloomStrength: 0` 不创建 Bloom transient
texture，也不记录其 pass。方向光走独立全局列表，不复制到每个 cluster；局部光与 near
plane 相交时使用保守 full-screen tile bounds，空 depth tile 使用 invalid slice range；index
budget 通过 sentinel + `atomicMin` 插入链确定性保留最低 light id。AreaLight 作为 global
light 使用与 ordinary Forward 相同的 RGBA32F LTC
LUT 和显式 LOD 查询，不按点光近似；directional、spot 与 point shadow
light 继续由共享 renderer 录制唯一 shadow atlas，再把同一 graph texture、shadow-first light
order、bias/cascade/matrix 数据返回 pipeline。clustered PBR 按物体 `receiveShadows`
标志使用 standard/reversed-depth comparison sampler 做 3×3 PCF，不复制 atlas、不绕过 Render
Graph，也不因启用阴影而整相机回退。Spot light record 提供解析式 cookie scale/offset/intensity/
softness 与归一化轴向 IES fit；所有灯光和 receiver 使用 uint32 light-layer mask，在 shader 入口 fail
closed。该合同不伪装成任意 cookie texture atlas 或原始 `.ies` 文件导入。材质 variant
manifest 在异步 factory 创建时 warmup Naga/pipeline，运行时新 variant 受固定预算与 submission
transaction 约束，并通过 diagnostics 暴露 warm、active、rejected 和耗时。初始 bucket 声明不合法、非 perspective/multisample
output 或不支持的 WebGPU 设备仍 fail-closed，不会静默退化到 WebGL 2。factory 的 required
limits 覆盖 object/geometry/visible/cluster/light-index 全部 buffer 与最坏 dispatch
dimension，在 runtime 分配前完成设备准入。

Clustered 的 runtime/factory 保留在
[`ClusteredForwardPlus.ts`](../src/render/pipeline/ClusteredForwardPlus.ts)，负责场景、功能状态和逐帧 Pass 编排。GPU
record ABI、compute Pass、raster shader、材质变体、display Pass 与可复用参数分别位于
[`clusteredLayout.ts`](../src/render/pipeline/internal/clusteredLayout.ts)、
[`clusteredComputePasses.ts`](../src/render/pipeline/internal/clusteredComputePasses.ts)、
[`clusteredRasterShaders.ts`](../src/render/pipeline/internal/clusteredRasterShaders.ts)、
[`clusteredMaterialVariants.ts`](../src/render/pipeline/internal/clusteredMaterialVariants.ts)、
[`clusteredDisplayPasses.ts`](../src/render/pipeline/internal/clusteredDisplayPasses.ts) 和
[`clusteredPassParameters.ts`](../src/render/pipeline/internal/clusteredPassParameters.ts)。这些是同一共享 GPU
Scene/Clustered 实现的模块边界，shader 字符串、variant cache 和稳定 Pass 实例保持原有合同。

设备恢复必须保留 runtime 创建时可见的完整公共 capability 超集，包括 limits 和全部公共 format/use/sample-count 查询；能力缩减会使恢复明确失败，而不是让旧 runtime 在后续 pass 中延迟出错。

相关代码：[`RenderPipelineHost.ts`](../src/render/internal/RenderPipelineHost.ts)、[`pipeline/`](../src/render/pipeline)、[`ScriptableRenderPipelineContext.ts`](../src/render/internal/ScriptableRenderPipelineContext.ts)。

### 1.4 WebGPU Compute 与 GPU-driven raster

Compute 不是 `Material`。它使用三个后端中立、不可变的 CPU 配置对象：

- `ComputeShader` 保存 Direct WGSL、entry point、workgroup size 和显式 binding ABI；
- `ComputeKernel` 保存 shader 与不可变 override constants；
- `ComputeRenderPass` 从 shader ABI 推导 graph
  access，在 prepare 阶段解析资源并复用显式 layout/pipeline/bind
  group，在 execute 阶段只发 direct 或 indirect dispatch。

compute binding 覆盖 uniform buffer、readonly/read-write storage buffer、显式 texture
view、filtering/non-filtering/comparison sampler 和完整覆盖的 write-only storage texture
view。`ScriptableRenderGraph.createTextureView()` 可选择 mip、array
layer、dimension、format 和 depth/stencil
aspect；sampled、storage、attachment 与 copy 共用这一个 view
identity。跨帧纹理由 renderer-owned 双/三缓冲 history recipe 管理；当前 history
recipe 明确限定为单 sample、单 mip、单 layer 的 2D color
texture。只有存活 writer 在有效 submission 后留下完整且未 discard 的 current 内容，才轮换 history；discard 使 current
slot 无效并保留最后一次完整存储的历史。跨帧 buffer 继续使用 renderer-owned
`StorageBuffer`。后者是公共逻辑资源，CPU 写入走统一 upload transaction，异步读取走 graph
copy、submission fence 和 staging map；每个 Renderer 同时只允许一个 pending storage-buffer
readback，调用方应串行等待。`cpu-shadow` 与 `reinitialize`
恢复策略明确区分“恢复 CPU 快照”和“恢复后必须由完整 GPU
writer 重新初始化”。GPU 写入只在有效 submission 后提交内容分歧，后续相同 CPU
bytes 仍会重新上传，避免 CPU shadow 错误掩盖 GPU 修改。

WebGPU 常规 buffer/texture upload 使用可复用 mapped staging arena。Apple mobile WebKit 的 mapped
upload 路径存在呈现稳定性问题，因此仅该平台在任何 command-buffer 工作开始前分别改用
`GPUQueue.writeBuffer` 和 `GPUQueue.writeTexture`。源数据先复制到复用的零偏移 scratch，以保持 frame
arena 子视图和 texture row
layout 的字节范围；每个在途 submission 保留独立的高水位 scratch 槽位，fence 完成后才回收，避免后续 UBO、顶点或 cubemap 写入覆盖较早的数据。一旦开始编码 copy、mipmap、render 或 compute 命令，后续写入仍回到 staging
copy，保留严格的命令顺序。

这是 Apple mobile WebKit 实现兼容路径，不是 WebGPU 标准限制；规范同时定义了
[immediate queue writes](https://gpuweb.github.io/gpuweb/#copies) 和 mapped `COPY_SRC` staging
buffer。相关 WebKit 报告包括 iOS 26 的
[整 canvas 闪烁](https://bugs.webkit.org/show_bug.cgi?id=301627) 和 mapped upload
[状态处理差异](https://bugs.webkit.org/show_bug.cgi?id=293062)。前者报告在 iOS
26.4 已修复，但 Hilo3D 在 iOS
26.5.2 仍复现 upload 数据陈旧或归零，因此不将两者视为已确认的同一根因。

`StorageGraphicsShader` 是独立的 WebGPU-only graphics source contract：vertex/fragment 仍由受控 GLSL
ES 3.10 storage subset 经统一预处理和 Naga 转为 WGSL，不接受手写 graphics WGSL；首版只允许 readonly
storage。其 Material/Scene texture reflection 仍保留 2D-array/3D/cube 与 sint/uint 类型表达，但
`GPUDrivenRenderPass` 绑定显式 graph texture view，并在 shader reflection、view dimension、sample
type 与 format 不兼容时于 prepare 阶段拒绝。`GPUDrivenRenderPass` 把这种 shader 与普通 `Material`
的 blend/depth/cull raster state 组合，并支持 vertex pulling、显式 vertex/index buffer、direct
draw、draw indirect 和 indexed draw indirect。compute、copy 与 raster 都通过同一 graph
access 建边，不读取 GPU 产生的 count、排序结果或 indirect arguments。普通 `sampler2D` 可以由显式
`sampleType: 'depth'` ABI 专门化为 WGSL numeric depth
texture；这条路径复用通用 GLSL→Naga 深度专门化，只允许 depth
texture 支持的 load/sample 操作，仍要求同名 texture/sampler binding。

Scriptable compute 与 GPU-driven raster 的 bind
group 采用两级生命周期：layout 和全部绑定资源都能反查到 `ResourceRegistry`
逻辑 handle 时，`ScriptableBindGroupResourceCache` 按 owner、group
slot、layout、资源 identity 与 buffer range 精确复用可恢复的 persistent bind
group；任何 frame/transient graph 资源都会使该 group 确定性回退到 submission-fenced frame bind
group。缓存不会把瞬态 texture/view 留到下一帧，也不会因为 descriptor 对象每帧重建而丢失稳定命中；device
generation 切换后，persistent recipe 使用同一逻辑 handle 重建原生 bind group。

cache 命中直接比较已有 recipe 与当前绑定，不重新创建 recipe 对象；storage
buffer 销毁通过反向依赖索引只失效引用它的 group，不扫描全部 owner，也不驱逐仍有效的闲置缓存。失效仅释放 registry
ownership，原生资源仍等待最后一次 submission fence。

普通 renderer list 也可以通过 `SceneRenderPass.storageShaderVariant` 使用 pass-global readonly
storage。固定 group 3 由整个 pass 共用，group 0–2 继续服务现有 pass/material/mesh
ABI；场景遍历、裁剪、排序、Material/Geometry/UBO 准备和 Mesh 事件仍走 shared renderer。storage-aware
variant 当前不合并 instanced batch，而是确定性展开为逐 Mesh direct
draw，保证正确性且不建立第二套场景渲染器。

Direct WGSL compiler 会反射并验证 entry point、literal workgroup size、workgroup storage、binding
ABI 与 pipeline override。Direct WGSL `f16` 先由 Naga
frontend 解析原始源码，再把 token-safe 的等价 f32 特化送入当前 `web-naga`
validator/writer；原始 f16 源码仍是 WebGPU artifact，并在 RHI 检查设备已启用 `shader-f16`
后进入原生 shader module/pipeline validation。不支持该 feature 的设备必须由 pipeline 根据
`supportsFeature('shader-f16')` 选择 f32 kernel，不能静默降级同一 shader。

WebGL 2 对 compute pipeline、storage binding 和 indirect draw 提供的是明确的 negative
implementation：在任何 native GL compute/storage 模拟之前失败，不使用 texture-backed SSBO、transform
feedback、fragment compute 或 CPU fallback。完整公共合同、目标场景组合方式与首发边界见
[`COMPUTE_AND_STORAGE.md`](./COMPUTE_AND_STORAGE.md)。

公共粒子系统复用同一条生产路径。CPU plan 把 liveness 编译后的 dense SoA 写入一个显式 per-instance
vertex stream，并由普通 `MeshDrawProcessor` 发出单次 direct instanced draw；WebGPU stateful
plan 由默认 Forward 的内建 feature 在透明场景之后记录 persistent state、alive/dead compact、spawn
initialize、per-view sort、renderer-data build 和 indirect storage raster。P3 stateless
plan 在兼容模块集上按 absolute emitter time 重建当帧 renderer input，compiled plan 的 persistent
state byte length 为零；WebGPU generator 只声明 parameter、renderer-data 与 indirect buffer，device
recovery 采用 `regenerate` 而不恢复 state/alive/dead list。全部 buffer/attachment 访问进入 Render
Graph，stateful simulation 每 application frame 最多推进一次，提交成功才提交 double-buffer
generation 与时钟。P4 在相同链路加入 analytic/scene-depth collision、GPU event
capture/route，以及只采样 Forward depth、在 fragment 内执行 depth compare 且不绑定同 pass depth
attachment 的 Soft Particle；GPU sub-emitter 的 event count 与 target state 不经过 CPU
readback。P5 在 portable path 增加按 Camera 刷新的 mesh instance bucket 与 ribbon segment instance
stream；WebGPU path 增加 GPU mesh-index scatter/per-asset indirect、独立 ribbon topology
index 的 Bitonic sort、segment compact 和 indirect draw。opaque/masked GPU mesh 在内建
`after-opaque` feature 中记录，transparent sprite/mesh/ribbon 在 `after-transparent`
记录，均先于同 injection point 的用户 Bloom；opaque feature 通过逐帧 `requiresSplitScene()`
只在可见 GPU opaque/masked emitter 存在时拆开 opaque/transparent scene
pass，空场景不付出额外 pass。CPU opaque/masked mesh 继续进入普通 renderer
list，只有显式启用时才提供 motion-vector role。lit particle 只打包 ambient 加最多四个 directional
light，不复制完整场景光照栈。Soft ribbon 与 Soft sprite 一样只采样当前 depth、不把 depth 作为同 pass
attachment。WebGL 2 上 GPU
feature 保持惰性，高级 GPU/quality 需求在编译期 fail-closed。公共合同与 P0-P5 边界见
[`PARTICLE_SYSTEM.md`](./PARTICLE_SYSTEM.md)。

相关代码：[`compute/`](../src/render/compute)、[`StorageBuffer.ts`](../src/render/StorageBuffer.ts)、[`storage/`](../src/render/storage)、[`ComputeRenderPass.ts`](../src/render/pipeline/passes/ComputeRenderPass.ts)、[`GPUDrivenRenderPass.ts`](../src/render/pipeline/passes/GPUDrivenRenderPass.ts)、[`ScriptableComputeDispatch.ts`](../src/render/renderer/ScriptableComputeDispatch.ts)、[`ScriptableGPUDrivenDraw.ts`](../src/render/renderer/ScriptableGPUDrivenDraw.ts)、[`compute_gpu_driven.ts`](../examples/compute_gpu_driven.ts)、[`compute_particles.ts`](../examples/compute_particles.ts)、[`compute_raytracing.ts`](../examples/compute_raytracing.ts)。

### 1.5 RenderGraphFrame：一帧的事务边界

`RenderGraphFrame` 把一帧固定为完整的同步事务：

```text
reset arena/uploads
    -> build graph
    -> compile graph
    -> validate uploads
    -> allocate/import live resources
    -> prepare passes
    -> begin RHI frame
    -> flush uploads
    -> execute passes
    -> validate staged sources and submission ownership
    -> submit
    -> commit resource revisions
```

如果 Build、Compile、Prepare 或 Execute 任一阶段失败，上传批次和资源使用记录会回滚；只有获得有效
`RHISubmission`
后，缓存 revision 与资源“本帧已使用”状态才会提交。这避免了“CPU 侧认为更新成功，但 GPU 命令并未提交”的状态撕裂。

所有 enlisted cache 的源 revision 和 ownership 在最后一个 Pass 完成后、`queue.endFrame()`
前验证。成功路径提交时不再重复扫描源数据。`endFrame()` 之后的 CPU
publication 或 observer 异常通过 execution
result 延后报告；其余 participant 仍完成提交，主 Pipeline、独立 renderer 与 readback 入口先登记 submission、接管提取资源并完成清理，不能把已提交帧当成未提交帧回滚。

Build/Setup 抛错或返回 Promise-like 时，Frame 在 `finally` 中 discard
builder，立即清空 Pass 参数和 import
provider 引用并归还构建存储；discard 幂等，旧 builder/handle 仍失效。编译失败和正常结束使用同一回收路径，连续错误不会为同一个串行 Renderer 积累未归还的 builder
storage。

`FrameArena`、`RHIUploadBatch`、Pass 参数、Builder/Compiler/Executor
Workspace 都采用高水位复用：容量增长到历史峰值后，稳态帧尽量复用已有数组、对象和 TypedArray，减少 GC 压力。

相关代码：[`RenderGraphFrame.ts`](../src/render/frame/RenderGraphFrame.ts)、[`FrameArena.ts`](../src/render/frame/FrameArena.ts)、[`RHIUploadBatch.ts`](../src/render/frame/RHIUploadBatch.ts)、[`FrameResourceUseTracker.ts`](../src/render/renderer/FrameResourceUseTracker.ts)。

## 2. RenderGraph 设计

### 2.1 图模型：声明“需要什么”，而不是立即操作 GPU

RenderGraph 使用数字 Handle 表示 Texture、Buffer 和 Pass。资源分为：

| 资源类型    | 含义                        | 典型用途                                                                 |
| ----------- | --------------------------- | ------------------------------------------------------------------------ |
| `transient` | 图执行器创建和管理          | MSAA Color、临时 Depth、compute scratch、间接参数、Readback Buffer       |
| `imported`  | 外部持久资源或延迟 Provider | Surface Texture、RenderTarget Attachment、renderer-owned `StorageBuffer` |
| `extracted` | 执行后把所有权交给调用方    | 自动创建的 Readback/Staging 资源                                         |

Pass 模板被严格分成三阶段：

- `setup`：只声明资源读写、Attachment、显式依赖和 Side Effect；不拥有 Device，也不能发命令。
- `prepare`：所有存活资源已经创建或导入，但 RHI
  Frame 尚未开始；用于提前准备 Pipeline、Framebuffer、Vertex Input 等后端对象。
- `execute`：唯一可以访问 `RHICommandContext` 并发出 RHI 命令的阶段。

三个回调都必须同步完成，返回 Promise-like 会立即使该阶段失败。`RGPassBuilder` 只在对应 `setup`
回调期间有效；回调返回或抛错后立即关闭，不能通过保留引用修改后续复用的 Pass 存储。setup 中也不能重入添加 Pass、编译或丢弃当前图。

同一外部 RHI 对象在一张图中只导入一次，重复导入返回同一内部 handle。延迟 provider 通过稳定的 owner
identity 去重；registry-backed 资源使用其
`ResourceRegistryHandle`，因此跨 Camera/invocation 的 StorageBuffer、history texture 和 shadow
atlas 共享同一套依赖及内容状态。重复 identity 的 descriptor、lifetime 和帧开始时初始化状态必须一致；不能按相同 descriptor 推断两个资源是同一分配。自定义 provider 闭包引用同一分配时也必须显式共享 identity。

Surface 使用延迟 Provider 导入。只有图编译后仍被存活 Pass 使用时，Executor 才调用
`surface.getCurrentTexture()`，从而把帧级 Surface Texture 的获取推迟到最后的安全时间点。

相关代码：[`RenderGraphBuilder.ts`](../src/render/graph/RenderGraphBuilder.ts)、[`RenderGraphResource.ts`](../src/render/graph/RenderGraphResource.ts)、[`SurfaceGraphBridge.ts`](../src/render/renderer/SurfaceGraphBridge.ts)。

### 2.2 编译：先证明图合法，再触碰 GPU

Compiler 是纯 CPU 阶段，主要完成：

1. 按实际 Device `capabilities` 规范化并校验 Buffer/Texture Descriptor。
2. 根据 texture/buffer 的 storage、vertex、index、copy、indirect、Attachment 和显式依赖统一建立 RAW、WAR、WAW 顺序；compute、copy 与 raster 不使用独立 hazard 系统。
3. 拒绝未初始化读取、Discard 后读取、同 Pass 非可移植读写反馈、Attachment 尺寸/采样数不匹配和依赖环。storage
   buffer 只有通过窄化的 `readWriteBuffer()` 才能合法原地读写；storage
   texture 仍不允许 sampled/write feedback。
4. 使用最小 source-index ready
   heap 的 Kahn 拓扑排序得到可复现的 Pass 顺序；每次选择当前可执行的最早录制 Pass，新解锁的较早 Pass 也优先于已就绪的较晚 Pass。调度复杂度为
   `O(E + P log P)`，indegree、ready heap 和 order 的 typed-array backing 按最高 Pass 数复用。
5. 以标记输出和 Side Effect
   Pass 为根，仅沿内容依赖做反向可达分析。RAW、附件 load、read-write 和显式 dependsOn 保留生产者；WAR/WAW 只约束存活 Pass 的执行顺序，不会让未使用的 reader 或被完整覆盖的 writer 复活。内部部分 buffer
   clear 显式声明保留旧内容，与整 buffer clear/copy 区分。
6. 计算存活资源的 `firstUse / lastUse` 生命周期区间。
7. 从实际存活 Pass 重建最终内容状态，记录是否被图写入、是否完整初始化；texture
   view 的 mip/layer/aspect 与 parent texture 使用同一判定，最终 discard 使对应内容无效。

这意味着大量错误会在创建临时 GPU 资源和 `queue.beginFrame()`
之前失败，两个后端获得相同的错误边界。图仍先验证全部 Pass 的依赖环，再做存活分析；调度工作区复用不改变历史 compiled
graph 的独立性。每帧仍构建独立图结果。RG1 对完整资源描述、初始化状态、访问、附件、输出和依赖做精确结构比较，命中时复用已验证调度、内容状态和生命周期；回调、参数、handle 与 import
provider 始终重新绑定到当前帧。

编译内部为 parent
texture 的 mip/layer/aspect 分配连续数字 hazard 区间，view 选择同一区间中的子集；Buffer 使用独立索引。writer、preferred
writer 和内容初始化状态以高水位 TypedArray 保存，避免逐子资源构造字符串与多次 Map 查找。每个 texture/view 的访问描述只规范化一次，每个 Pass 的 depth/stencil 附件只验证一次；编译完成或失败后清空对象引用，历史 compiled
graph 不引用复用工作区。

相关代码：[`RenderGraphCompiler.ts`](../src/render/graph/RenderGraphCompiler.ts)、[`RenderGraphPassScheduler.ts`](../src/render/graph/RenderGraphPassScheduler.ts)、[`RenderGraphValidation.ts`](../src/render/graph/RenderGraphValidation.ts)。

结构缓存最多保留四个已提交计划，超过 2048 个资源/Pass 或 65536 个签名标量的图继续完整编译。设备 identity/generation 或 capability 快照变化会清空缓存；resize、format、sample
count、subresource、load/store、读写或依赖变化使对应计划失效。新计划只有有效 submission 后才发布，不保留用户闭包、参数或原生资源。完整校验仍发生在首次编译或结构变化时，命中帧仍在 RHI
frame 前校验实际 import、upload 与 pass preparation。

### 2.3 执行：资源准备、Pass 执行与提交围栏

Executor 的顺序是：

1. 为存活资源租用 Workspace。
2. 从按 Descriptor 分桶的瞬态资源池取资源，或调用 Imported Provider。
3. 逐 Pass 执行 `prepare`，并准备可选 profiling
   QuerySet/Buffer；此时没有 CommandContext，确保原生对象创建不落入 Draw 热路径。
4. `graphicsQueue.beginFrame()`。
5. 在第一个 Pass 前统一 Flush `RHIUploadBatch`。
6. 按编译后的稳定顺序执行 copy、render 和 compute Pass；一个 command context 同时只允许一个 open
   render/compute pass。
7. 验证 staged source/ownership，然后由 `graphicsQueue.endFrame()` 得到 `RHISubmission`。
8. 等提交完成后再把瞬态资源归还池、释放 Workspace；提交失败则丢弃相关资源。

RG1 将 descriptor 完全兼容且 `lastUse < firstUse` 的逻辑 transient
texture 映射到同一物理纹理；view 的使用区间合入 parent，重叠区间不能共享。Imported、history、extracted 资源和 buffer 不参与同帧纹理复用。所有逻辑别名共享唯一 allocation
owner，直到整个 Submission 完成才归还资源池；prepare/execute/submit 失败沿原有回滚路径清理一次。这是物理纹理复用，不是原生 heap
aliasing。

已完成提交的闲置资源按使用顺序淘汰，最多保留 128 项、估算 256 MiB，闲置超过 120 次 graph
execution 也会淘汰。纹理估算包含 mip、layer、3D depth、压缩块和 MSAA；opaque
depth 格式采用保守字节数，不声称等于驱动实际显存。待提交完成的资源不计入闲置预算，也不能提前销毁；固定 descriptor 在预算内继续精确复用。这使连续 resize/动态分辨率的历史尺寸有界；单帧工作集超过闲置预算时允许重新分配，预算不限制有效渲染工作。

Descriptor
bucket 只链接可用的 idle 资源，不扫描在途分配；常见精确匹配获取为 O(1)，hash 碰撞仍逐项检查结构相等，不影响正确性。bucket 在存在租用资源时保留，避免每帧删除/重建索引。Executor 高水位记录只保留执行所需标量和当前资源，释放时不滞留旧 compiled
resource 或 provider 闭包。

相关代码：[`RenderGraphExecutor.ts`](../src/render/graph/RenderGraphExecutor.ts)、[`RenderGraphTransientResourcePool.ts`](../src/render/graph/RenderGraphTransientResourcePool.ts)、[`RenderGraph.ts`](../src/render/graph/RenderGraph.ts)。

### 2.4 可选 CPU/GPU 时间线

Canvas 注册 `RendererDiagnostics`，或活动 RenderPipeline 声明内部 timing consumer（例如
`TemporalAA.dynamicResolution`）时，`RenderGraphFrame` 才创建帧级 timeline
recorder。它记录 record、compile、prepare、execute 四个 CPU 区间、逐 Pass CPU 时间以及编译后的资源
`firstUse / lastUse`，以及结构缓存命中和 transient logical/peak-live/physical
bytes。字节数按 descriptor 估算，不包含 imported/history/extracted、其他在途帧或 driver
padding。测量方法见 [SRP protocol](../benchmarks/srp/README.md)。启用 `timestamp-query`
的 WebGPU 设备还会为每个声明了原生 render/compute 类别的 Graph Pass 自动写入起止 timestamp，经
`QUERY_RESOLVE -> COPY_DST|MAP_READ` 三槽 ring 异步回读；生产帧从不等待 map，槽位占满只把该帧标记为
`saturated`。没有 diagnostics 且 pipeline 不消费 timing 时，不创建 QuerySet/resolve/readback 资源，也不在逐 draw 路径增加分支；dynamic-resolution
runtime 被替换或销毁后，旧 submission 的异步 snapshot 仍只投递给捕获它的旧 runtime，不能污染恢复后的 controller。

`queue.endFrame()` 是提交边界。初始 timeline consumer 抛错会在上传 revision、runtime
submission 回调、history 和资源提交清理完成后向调用方报告，不能再 abort 已提交的 GPU frame，也不调用
`frameDiscarded()`。诊断 sink 和 runtime
sink 分别调用、分别观察返回的 Promise-like；异步 observer 失败沿 renderer 的错误报告通道送出，与 GPU
readback 失败分开，不把有效的 timestamp 结果改成 `failed`，不污染 submission 状态。

GPU
Scene 真机采集在队列完成后按需统计 WebGPU 自有 buffer 和 texture 的容量，并单列仍驻留的上传页。texture 与 Render
Graph 共用 mip、层数和采样数的估算。WebGPU 队列在原生提交成功时公布本次经过暂存页的上传字节。测量范围见[大场景采集协议](./ENGINEERING.md#gpu-scene-scale-measurements)。

RHI 同时提供 submission-aware `RHIQuerySet`、pass timestamp
writes、显式 resolve，以及 command、render pass、compute pass 的 debug
group/marker。WebGPU 转发原生命令；WebGL 2 对 query/timestamp 明确 fail-fast，debug
annotation 保留嵌套验证但不伪造扩展能力。

相关代码：[`RenderGraphTimeline.ts`](../src/render/graph/RenderGraphTimeline.ts)、[`RenderGraphGPUProfiler.ts`](../src/render/graph/RenderGraphGPUProfiler.ts)、[`RHIQueryValidation.ts`](../src/render/rhi/core/RHIQueryValidation.ts)。

## 3. RHI 设计

### 3.1 WebGPU 风格、可移植子集

RHI 的对象模型接近 WebGPU：`Device / Queue / CommandContext / RenderPass / ComputePass / Surface / Buffer / Texture / QuerySet / Sampler / Shader / BindGroup / GraphicsPipeline / ComputePipeline`。但它不是 WebGPU
API 的简单拷贝。普通 raster 合同是 WebGPU 与 WebGL 2 的可移植子集；WebGPU-only compute/storage/
indirect 合同仍定义在 backend-neutral core 中，并要求不支持的 WebGL 2 后端在 native
call 前明确拒绝。

RHI Core 不依赖任一具体后端，也不允许原生 `GPU*` 或 `WebGL*`
类型跨越边界。上层只能依据统一 Descriptor、Usage Flags、Format、Capabilities 和命令合同编程。

相关代码：[`core/`](../src/render/rhi/core)、[`RHIArchitecture.test.ts`](../test/spec/rhi/portable/RHIArchitecture.test.ts)。

### 3.2 Device 与 Surface 分离

Device 负责资源、Pipeline、Queue、能力和丢失状态；Surface 负责 Canvas 配置、当帧纹理获取和显式
`present()` 边界。

这个拆分带来几个直接收益：

- Device 可以先于 Surface 存在，渲染资源不与默认帧缓冲绑定。
- Surface Texture 明确是 `frame` 生命周期，`present()` 后立即失效。
- Offscreen RenderTarget、Readback 和 Canvas 呈现共享同一套资源/命令语义。
- WebGPU 的隐式浏览器呈现与 WebGL 2 的默认帧缓冲行为被收敛为一致的显式生命周期边界。

相关代码：[`RHIResources.ts`](../src/render/rhi/core/RHIResources.ts)、[`RHISurface.ts`](../src/render/rhi/core/RHISurface.ts)。

### 3.3 显式 Queue 与帧状态机

当前 RHI 暴露一个互斥 Frame Scope：

```text
queue.beginFrame()
    -> upload/copy/clear/render pass/compute pass commands
    -> queue.endFrame() -> RHISubmission

失败路径：queue.abortFrame()
```

`RHICommandContext` 允许 copy/clear 在 pass 外执行，并保证 render pass 与 compute
pass 不会同时打开；direct/indirect dispatch、draw/drawIndexed
indirect 分别只能出现在正确 pass 内。后端可以立即执行或延迟编码，但上层无法观察或依赖这一差异。`RHISubmission.done`
是资源原生生命周期的围栏：逻辑 `destroy()` 可以立即生效，真正的原生释放必须等所有引用它的提交结束。

相关代码：[`RHICommands.ts`](../src/render/rhi/core/RHICommands.ts)、[`RHIQueue.ts`](../src/render/rhi/core/RHIQueue.ts)。

### 3.4 能力驱动与统一验证

每个 Device 创建一个不可变 `RHICapabilities`
快照，包括 Feature、Limit 和逐 Format 的 sampled/filterable/renderable/blendable/storage/sampleCounts 信息。

所有 Descriptor 和跨资源操作先经过共享验证层：

- 资源 Usage、尺寸、对齐和格式能力。
- BindGroup/Pipeline Layout 兼容性。
- compute workgroup/dispatch limits、storage binding 数量与 range/dynamic alignment、storage texture
  format/access/sample count、clear/indirect usage/offset/range，以及 pass 状态机。
- Attachment 子资源、load/store、read-only
  aspect 与 Pipeline 写入兼容性，以及 Copy、Mipmap 和 Map 约束。
- Device Ownership、Device Generation、Destroyed 状态。

因此，上层不会用“先调用后端，再从原生错误猜能力”的方式分支；同一非法输入在两套后端上尽量得到同一类
`RHIValidationError`。

相关代码：[`RHICapabilities.ts`](../src/render/rhi/core/RHICapabilities.ts)、[`RHIValidation.ts`](../src/render/rhi/core/RHIValidation.ts)、[`RHICopyValidation.ts`](../src/render/rhi/core/RHICopyValidation.ts)。

### 3.5 Shader 产物在 RHI 之上完成分流

普通引擎材质仍以 GLSL ES 3.00 为唯一来源，`ShaderArtifactCompiler`
在进入 RHI 前生成后端专用 Artifact：

- WebGL 2：保留 GLSL，补齐 Uniform Block 与 Combined Sampler 的可移植 Binding 计划。
- WebGPU：通过 Naga 将 GLSL 转译为 WGSL，并生成同一套 Binding、Vertex Input、Fragment Output
  Reflection。

RHI 只接收已经带后端判别、代码、入口、Reflection 和 Cache Key 的 Shader
Artifact。这样 Shader 语言差异不会污染 RenderGraph 或 RHI 命令层。

WebGPU compute 是一个有意的独立 source contract：`ComputeShader` 接受 Direct WGSL，
`WgslComputeShaderCompiler` 必须先用 Naga WGSL frontend 校验语法、entry point、workgroup
metadata 与显式 binding ABI，再形成 RHI artifact。它不经过 GLSL 转换，也不改变普通 graphics
shader 的单一 GLSL 来源。f16 原始源码通过 Naga frontend，validator/writer 使用等价 f32 特化规避当前
`web-naga` writer 缺陷；原始源码仍必须通过 capability gate 和真实 WebGPU pipeline。buffer
binding 的 exact minimum 则按 WGSL store type 的 `SizeOf` 推导，runtime
array 按一个元素计算。storage-aware raster 则使用 `StorageGraphicsShaderCompiler` 的受控 GLSL ES
3.10 readonly storage subset，仍经 engine preprocessing、Vulkan GLSL
4.50 和 Naga 生成 WGSL；仓库不维护手写 graphics WGSL 镜像。当该受控 shader 的显式 ABI 把普通 float
sampler 标记为 numeric depth 时，compiler 在 Naga 后复用统一 depth specialization，把 WGSL
sampled-float texture 与标量返回值改写为 depth texture 合同。

WebGPU mipmap utility 同样在设备创建前从 GLSL ES 3.00 经 Naga 准备为 Shader
Artifact，再注入具体设备。共享 Renderer 复用已初始化的材质 compiler；低层 `RHIFactory`
不反向启动 shader 编译，而是把 mipmap Artifact 作为 WebGPU device create
options 的必填依赖，使该能力在类型和运行时合同中都显式可见。Shader
module、layout 和 sampler 在设备创建阶段建立，按 format 复用的 pipeline 与逐 mip/layer view、bind
group 在 texture allocation 阶段准备；`generateMipmaps()` 的 execute 路径只编码 render
pass，不创建这些原生对象。

相关代码：[`ShaderArtifactCompiler.ts`](../src/render/renderer/ShaderArtifactCompiler.ts)、[`GlslToWgsl.ts`](../src/render/shader/GlslToWgsl.ts)、[`WgslComputeCompiler.ts`](../src/render/shader/WgslComputeCompiler.ts)、[`StorageGraphicsShaderCompiler.ts`](../src/render/shader/StorageGraphicsShaderCompiler.ts)、[`NagaModule.ts`](../src/render/shader/NagaModule.ts)。

### 3.6 坐标与纹理行方向合同

共享前端使用一套明确的坐标合同，业务代码不能用“当前后端是 WebGPU”作为临时翻转条件：

- public projection 保持 OpenGL `[-1, 1]` clip Z；WebGPU shader artifact 仍只在统一编译边界映射到
  `[0, 1]`。`Camera.depthMode='standard'` 把 near/far 映射到 `-1/+1`，`reversed` 映射到
  `+1/-1`；Perspective `far:null` 使用无限远投影。
- depth mode 同时决定 attachment clear（standard `1`、reversed `0`）、material
  compare 方向、sampled-depth comparison sampler、shadow bias 符号和 picking
  target。RenderTarget 明确保存 `depthMode`，与 active
  Camera 不匹配时在 graph 执行前失败；多 camera 只有 depth mode 相同才能 load 前一 camera 的 surface
  depth。
- `cameraRelative:true`（high-end profile 自动启用）按 application
  frame 的首个主 Camera 选择一个共享 render origin。GPU camera/model/instance
  translation 减去该 origin；CPU world matrix、scene
  identity、frustum、project/unproject 和交互坐标不改写。共享 origin 使同一帧的 shadow、overlay 与多 camera
  pass 可以引用同一 object-frequency UBO。
- current/previous camera、model、instance、joint palette 与 morph weight 随 upload
  transaction 提交；首次出现或 `Node.invalidateTransformHistory()`
  后 previous=current，失败帧回滚，device recovery 使旧 generation 无效。

- world、view、clip 与交互物理空间都以 `+Y` 向上；DOM pointer 的 `+Y` 向下只在输入边界转换一次。
- glTF UV、引擎管理的 2D Texture、CubeTexture 各 face、texture
  upload/update 和公开 readback 都把第 0 行定义为顶部。WebGL
  2 的底部原生 sampler/FBO 行方向由上传、readback 与共享 shader helper 消化，不暴露给材质或 glTF
  loader。
- 普通材质采样通过 `hiloTextureUV()` 把 top-left logical UV 转成 native sampler UV；WebGL 2 在 cube
  face 上传与拷贝边界适配行方向，cube 环境采样因此通过 `hiloTextureCubeDirection()`
  保持连续的原始方向，避免破坏跨 face 的 seamless filtering。base
  color、normal、metallic/roughness、anisotropy、clearcoat、BRDF LUT、LTC
  lookup、Sprite、粒子、ribbon/trail 与贴图 mesh 都服从这一规则。任何直接接收 logical UV 的
  `texture()`/`textureLod()`
  调用都是合同违规；只有明确记录为 backend-native 的坐标可以跳过 helper，并且必须由上下不对称的 WebGL
  2/WebGPU 方向性 fixture 证明行方向一致。2D Sprite 因共享 PlaneGeometry 与 atlas
  rect 的正负高度语义，在 vertex 阶段完成且只完成一次 WebGPU native V 归一化；`Texture.flipY`
  两种策略都必须进入同一个方向性 fixture。
- fullscreen quad 自身仍以 bottom-left geometry UV 表达，因此 scene/render-target
  sampling 使用不同的
  `hiloRenderTargetUV()`；不能在 vertex、fragment、present 和单个 effect 中重复翻转。
- Shadow Atlas 的 rect 始终以 top-left 正向 scale/offset 保存；light-space
  projection 在映射进 rect 前通过同一个 `hiloRenderTargetUV()` 转成 backend-native render-target
  sampler 坐标。不能把 WebGPU 所需的 V 翻转预先写进共享 LightBlock，否则 WebGL 2 会再次翻转投影。
- `gl_FragCoord` 是 backend-native 输入。需要 ShaderToy 式 bottom-left screen
  coordinate 时必须把 attachment size 传给
  `hiloBottomLeftFragCoord()`。不依赖方向的随机 dither 可以继续直接使用 native fragment position。
- compute/storage image 的 row 0 是顶部；compute presenter 只在 storage-row 到 fullscreen native
  UV 的边界转换一次。CPU readback 仍返回 top-to-bottom rows。
- 普通 Forward/ShaderMaterial scene color 必须保持线性，surface
  output 负责唯一一次 linear-to-sRGB。自定义 RenderTarget pipeline 若已经完成 display
  transform，必须在 presentation options 中声明
  `colorEncoding: 'srgb'`；未声明时按线性输入处理，不能依赖 backend 或 attachment
  format 猜测内容编码。

这套合同覆盖 ShaderToy、Life Game、Bloom/Color Uber、opaque scene texture transmission、Shadow
Atlas、compute particles、compute path tracer、普通 glTF 材质与 cube
IBL。方向性 fixture 同时验证 WebGL 2/WebGPU 的 render-target copy、managed 2D texture、cube-face
top/bottom 和不对称投影阴影，避免某个 example 修正后另一个路径再次反向。

相关代码：[`Camera.ts`](../src/camera/Camera.ts)、[`DepthConvention.ts`](../src/render/renderer/DepthConvention.ts)、[`BuiltInUniformBlockManager.ts`](../src/render/BuiltInUniformBlockManager.ts)、[`portableCoordinates.glsl`](../src/shader/method/portableCoordinates.glsl)、[`uv.frag`](../src/shader/chunk/uv.frag)、[`textureEnvMap.glsl`](../src/shader/method/textureEnvMap.glsl)、[`fullscreen-orientation.ts`](../test/ui/fixtures/fullscreen-orientation.ts)、[`shadow-orientation.ts`](../test/ui/fixtures/shadow-orientation.ts)。

## 4. WebGPU / WebGL 2 双后端如何实现同一合同

| 维度             | WebGPU 后端                                            | WebGL 2 后端                                         | 共享层看到的内容                     |
| ---------------- | ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------ |
| Device 创建      | 异步请求 Adapter/Device                                | 同步获取 WebGL2 Context                              | `RHIDevice` + `ready`                |
| 命令模型         | `GPUCommandEncoder` 延迟编码，`queue.submit()`         | RHI 命令调用时立即执行 GL API，帧尾 `gl.flush()`     | `beginFrame/endFrame/abortFrame`     |
| Pipeline/Binding | 原生 graphics/compute Pipeline、BindGroup/Layout       | Graphics Program；compute/storage 创建前 fail-closed | 显式 RHI pipeline/layout/binding     |
| Compute/Indirect | ComputePass、dispatch、clear、draw indirect 一跳映射   | 不模拟 compute/storage/indirect；native GL 前拒绝    | 同一 graph、command scope 与验证合同 |
| Vertex Input     | 原生 Pipeline Vertex State                             | 精确绑定包对应的 VAO Cache                           | `PreparedDraw` Vertex/Index Binding  |
| Render Target    | 原生 Texture View / RenderPass                         | Default/Offscreen FBO 与 DrawBuffer Cache            | Attachment Descriptor                |
| Surface          | `GPUCanvasContext.getCurrentTexture()`，浏览器隐式呈现 | 默认 Framebuffer 的帧级包装                          | `getCurrentTexture()` + `present()`  |
| Shader           | WGSL ShaderModule                                      | GLSL Shader/Program                                  | `RHIShaderArtifact` + Reflection     |
| 上传             | 可复用 Mapped Upload Page，编码 Copy                   | PBO/直接 GL 上传路径                                 | `RHIUploadBatch`                     |
| 提交完成         | `onSubmittedWorkDone()`                                | 同步命令模型下的 Submission 边界                     | `RHISubmission.done`                 |

WebGPU 后端基本把 RHI 对象映射到原生 WebGPU 对象，并显式保留一帧引用直到提交完成。WebGL
2 后端则在内部实现 graphics Pipeline、BindGroup、RenderPass 和 Surface 语义，用 State
Tracker、VAO、Framebuffer、Sampler 等缓存把状态机 API 适配为同一个显式合同。

两者的差异只存在于 [`backends/webgpu/`](../src/render/rhi/backends/webgpu) 和
[`backends/webgl2/`](../src/render/rhi/backends/webgl2)
内。生产工厂只从这两个 RHI 后端目录创建设备；旧 RHI wrapper 与 feature driver 已删除，仓库只有
`SharedRendererDriver` 这一条生产渲染路径。

## 5. 资源、缓存与恢复

### 5.1 热路径准备与缓存

`PreparedDraw` 是后端无关、分配稳定的 Draw Packet。它通过 Geometry、Material Variant、Render
State、Resource Binding、Target 和 Device Generation
revision 判断是否复用。执行时只顺序读取已准备好的 Pipeline、BindGroup、Buffer 和 Draw 参数。

共享层还维护 Buffer、Texture、Shader、Pipeline、BindGroup、Uniform Binding、RenderTarget 和 Shadow
Atlas 等缓存；compute/storage 路径另有 `StorageBufferResourceCache`、compute pipeline/sampler
cache、storage graphics/GPU-driven pipeline cache、只接纳 registry-stable 依赖的 scriptable
bind-group cache 和复用的 dispatch/draw state。后端再维护与原生 API 相关的 Vertex
Input、Framebuffer 和状态缓存；WebGPU 持久/瞬态 Texture 的默认全资源 native Texture
View 也按 Texture 复用，同时仍为每次 RHI `createView()` 返回独立逻辑对象。`frame` 生命周期的 Surface
Texture View 不跨帧复用，因为 `present()` 后对应 Canvas Texture 已失效。诊断计数器统一记录 Cache
Hit/Miss、Pipeline/BindGroup/Vertex Buffer Switch、Native State Call 和 Transient
Allocation，并分别公开 indirect draw、dispatch、精确 direct workgroup、buffer clear、compute
pipeline/bind-group switch；indirect dispatch 不从 CPU 猜测 workgroup 数。

Mesh processor 的资源事务与场景语义激活是两个有序阶段。只使用其 buffer、texture 和 resource-use
cache 的 scriptable pass 可先走 resource-only 阶段；如果同一帧稍后出现真实 mesh
draw，再补一次 application-frame semantics。这样既保持 submission
commit/rollback 和 device-loss 恢复边界不变，也避免多 pass
pipeline 为每个 bucket 重复遍历场景并打包全部灯光。Clustered
Forward+ 进一步把同 attachment 的 fixed-bucket indirect draws 汇入高水位复用的内部 batch
pass：Render Graph 仍声明全部 storage/vertex/index/indirect 依赖并准备独立 draw
packet，但 depth/color 各只打开一次原生 render pass。普通 WebGPU instance batch 按 Mesh identity 与
`worldMatrixVersion` 缓存 inverse-transpose normal matrix；静止 batch 不再每帧清空并重算全部 normal
matrix，diagnostics 可观测累计重算数。

### 5.2 提交感知的生命周期

`ResourceRegistry`
保存逻辑资源 Handle 和可重建 Recipe，不把原生 Handle 暴露给业务层。`SubmissionResourceTracker`
只在连续的已提交帧完成后回收零引用资源；失败的提交也会结束原生所有权，但错误仍通过公开 Promise 传播。device
loss 恢复成功且全部稳定 cache 已同步后，recovery
coordinator 会在 renderer 共用的 mesh、fullscreen 和 shadow submission
tracker 以及 compute/storage 使用跟踪全部到达 idle 边界后，确认并清除这次旧 generation 已经处理的 submission-fence 失败；tracker/collection 内部失败不会被清除，后续
`waitForIdle()` 也只观察恢复后的新 fence 失败。

这解决了典型的 GPU 异步生命周期问题：CPU 已经不再引用某资源，不代表 GPU 已经执行完使用它的命令。

### 5.3 Device/Context 丢失恢复

WebGL Context Lost 或 WebGPU Device Lost 后，`RHIRecoveryCoordinator`
会关闭资源访问闸门、创建同后端替代 Device、按 Recipe 重建资源、重新创建并配置 Surface，再同步 Texture/Buffer/Fullscreen/RenderTarget/StorageBuffer/compute/GPU-driven 等缓存。恢复前的 Device
Generation 会让旧对象确定性失效，避免误用陈旧原生资源。

`StorageBuffer` 的公共 identity 在恢复后保持不变，但内容语义由创建时策略决定：`cpu-shadow`
重建最近 CPU 快照，不声称保留之后的 GPU 写入；只在 GPU 上发生过变化的 `cpu-shadow`
资源会回到初始或最后一次 CPU 写入状态，而不是丢失前的设备端状态。`reinitialize`
重建设备 allocation 后保持未初始化，直到 graph 中的完整 writer 成功提交。读取、indirect 使用或依赖旧内容的 partial
read-write 会在此之前失败。

替代 Device 在接管 registry 前会重新验证 pipeline 静态 requirements 和创建时可见的公共能力下限；能力缩减会让恢复明确失败，而不是带着不兼容 runtime 继续执行。显式
`releaseGPUResources()` 会清除 pipeline persistent target 记录，后续帧再按同一 backend-neutral
recipe 重建。

相关代码：[`ResourceRegistry.ts`](../src/render/renderer/ResourceRegistry.ts)、[`SubmissionResourceTracker.ts`](../src/render/renderer/SubmissionResourceTracker.ts)、[`RHIRecoveryCoordinator.ts`](../src/render/renderer/RHIRecoveryCoordinator.ts)。

## 6. 当前渲染架构的优势

![Hilo3d 渲染架构优势](./assets/hilo3d-rendering-advantages.png)

### 6.1 一次实现，两端一致

场景遍历、灯光与阴影、Pass、材质、资源准备和 Draw
List 都只有一份实现。增加新 Pass 或优化排序策略时，默认同时作用于 WebGPU 与 WebGL
2，减少功能漂移和双份维护成本。WebGPU-only
compute 也复用这套前端、graph、事务和恢复机制；所谓“only”只限定执行后端，不建立第二套 renderer。

### 6.2 后端差异有清晰边界

RHI
Core 无原生 API 类型，Renderer 热路径也不根据后端逐 Draw 分支。具体后端只实现资源、命令、Surface 和原生缓存；问题更容易定位，模块也更容易单独测试。

### 6.3 图级正确性优先

RenderGraph 在 GPU 执行前统一检查依赖、资源初始化、Attachment 兼容性和能力约束，并裁掉无效 Pass。相比手工串联命令，这种设计更适合继续扩展 Shadow、Post
Process、多 RenderTarget 和 Readback 流程。

### 6.4 稳态低分配、低状态开销

FrameArena、高水位 Workspace、Pass
Storage、PreparedDraw 和多层 Cache 把创建对象、Descriptor 归一化、Shader/Pipeline/BindGroup/Vertex
Input 准备尽量移出 Draw 热路径。不透明物体聚类和 Instancing 进一步减少 Pipeline 与资源切换。

### 6.5 生命周期与异常路径完整

上传有事务回滚，资源释放受 Submission Fence 保护，Surface Texture 有显式失效边界，Device
Generation 阻止陈旧对象复用，Context/Device
Lost 有统一恢复协调。这些能力对长时间运行、动态资源和复杂后处理场景尤其重要。

### 6.6 为继续演进保留结构空间

RenderGraph 的声明/编译/执行分层、Capabilities 驱动的 RHI，以及 Shared
Renderer 的组合式 Pass，使未来加入新的图优化、调试可视化或更多可移植 GPU 能力时，不需要重新拆分 WebGPU/WebGL
2 两套上层渲染器。

## 7. 当前边界与使用注意

- RHI 已有互斥 render/compute pass、direct/indirect dispatch、clear 和 indirect
  draw 合同，但仍只有一个 frame command scope，不提供 async
  compute、多 queue、用户 barrier 或 native encoder escape hatch。
- `storage-buffer`、`storage-texture`、`compute-pass` 与 `indirect-draw` 是 WebGPU-only
  capability。显式或自动选择 WebGL 2 时不会模拟或静默跳过；pipeline
  requirements 会在创建阶段排除不兼容后端。
- graph texture 把物理 texture 与显式 view 分离；mip、array layer、dimension、compatible
  format 和 depth/stencil aspect 都进入 subresource
  hazard。不同 subresource 可以在同 pass 使用，重叠的 sampled/write feedback 继续 fail-closed。
- storage texture binding 仍是 write-only 且必须完整覆盖所选单 mip view；跨帧 texture 使用
  `acquireHistoryTexture()` 的 renderer-owned 双/三缓冲 recipe；当前 recipe
  fail-closed 为单 sample、单 mip、单 layer 的 2D color
  texture。history 只在有效 submission 且 current 确有存活 writer 并保留完整内容时轮换；最终 discard 不发布新 history。resize/format/quality
  revision、显式 invalidation 和 device
  recovery 都递增 generation 并使旧内容失效。跨帧 buffer 继续通过 `importStorageBuffer()`
  导入；engine-managed sampled 2D texture 通过 `importTexture()` 导入，并沿用 `TextureResourceCache`
  的上传、sampler-independent image identity、恢复与 submission transaction。
- 每个 Renderer 同时只处理一个 `StorageBuffer.read()`；并发 readback 会明确拒绝。`cpu-shadow`
  恢复 CPU 快照而不保留 GPU mutation；需要保留或重算 GPU-only 状态时选择合适策略并显式重建。
- `SceneRenderPass` 已能让普通 renderer list 在 group 3 读取 pass-global storage；命中 instancing
  batch 时会展开为 direct per-mesh draw。需要 storage
  instancing 的后续优化不能改变这个确定性正确性合同。
- 自定义 SRP 可以直接使用 `ClusteredForwardPlusPipelineFactory` 获得已注册 opaque PBR bucket 的 GPU
  Scene、Hi-Z、3D cluster allocator 和共享 surface/BRDF 的 storage PBR；常用 metallic/roughness
  PBR 贴图已原生进入 GPU path，clustered variant 只替换 light iteration。内置 Forward
  feature 已支持 portable sampled depth，但不会把任意 layered/transparent
  material 自动改写为 clustered
  variant。未注册、runtime-incompatible、deformed、transparent 或超过 GPU
  Scene 容量的 mesh 使用共享 Forward compatibility path；renderer list 的 identity
  exclusion 保证 GPU-managed mesh 不会被重复绘制。
- G0/L0 renderer browser fixture 直接构造普通 `Mesh` 与动态局部光，覆盖 dirty
  database、previous-frame Hi-Z cull/LOD/compact、fixed bucket indirect depth/color、depth-driven 3D
  cluster count/prefix/write、HDR/Bloom/ACES 和按需 diagnostics；readback 不参与 draw 或 light
  allocation。独立 scale fixture 覆盖 100k static + 10k dynamic、256 lights 和 device
  recovery 的规模正确性；fixture 将连续提交的 CPU frame-record 时间与 batch GPU
  completion 分开报告，不在每个采样帧内
  `waitForIdle()`。可比较的物理 GPU 性能回归阈值仍使用单独的受控基线协议。
- 旧的 WebGPU-only effect 页面同时是可展示 example 与真实浏览器验收：depth prepass → sampled-depth
  tile cull → Scene group-3 storage、Gaussian cull/reorder/indirect draw，以及 1024 粒子 Hilo3D
  wordmark 的 fractal value/curl noise、呼吸、涡旋、回归、compact、GPU indirect additive
  glow。Forward+/Gaussian 算法仍是 acceptance-scale，整个页面也不是生产性能 baseline。
- 独立交互式粒子页面使用 65,536 个持久 storage body，其中 4096 个组成连续可读的 Hilo3D word
  lattice，61,440 个组成独立的分层星空、极光/星云与 cyber-dune deep field；std140
  pointer/time 控制块、三 octave value/curl
  noise、回归/轨道/鼠标力场、低频流星头部碰撞和尾迹力场与边界碰撞共用一次 compute。compute 同帧生成两组 draw
  arguments，deep field、velocity halo 和 luminous core 由 Render Graph 中三次 storage-aware
  indirect `GPUDrivenRenderPass` 完成，不走原生 WebGPU bypass 或粒子状态 readback。
- Direct WGSL `f16` 已进入 Naga frontend、等价 f32 validator/writer、RHI feature gate 与真实 WebGPU
  pipeline 的闭环；workgroup memory、barrier、atomic 与受验证的 scalar override 继续使用同一路径。
- compute buffer 的 `minBindingSize` 由 WGSL store type 精确推导；runtime
  array 按标准要求替换为一个 element。调用方仍可声明更强下界，但低于 shader-derived
  minimum 会在创建任何 native pipeline 前拒绝。
- RenderGraph 每帧重新 Build，并重新绑定帧内状态；精确匹配时复用已提交的结构调度。
- 同帧复用仅覆盖完全兼容且生命周期不重叠的 transient texture；没有原生 heap aliasing、buffer
  aliasing 或在途资源提前回收。
- WebGL
  2 的立即执行与 WebGPU 的延迟提交无法在原生层完全相同，RHI 保证的是上层可观察合同和错误边界一致。
- WebGPU Shader 路径依赖异步初始化 Naga Translator，因此显式 WebGPU 创建必须等待 `ready`。
- WebGPU 没有 `preserveDrawingBuffer`
  等价物；需要保留结果时应使用显式 RenderTarget、Copy 或 Readback Pass。

## 8. 核心代码索引

| 关注点                         | 入口                                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stage 与后端策略               | [`Stage.ts`](../src/core/Stage.ts)                                                                                                                                       |
| 公共 Renderer 与一次性后端选择 | [`Renderer.ts`](../src/render/Renderer.ts)、[`RendererFactory.ts`](../src/render/internal/RendererFactory.ts)                                                            |
| Compute/storage 后端选择       | [`RenderPipelineBackendSelection.ts`](../src/render/internal/RenderPipelineBackendSelection.ts)                                                                          |
| 双后端共享渲染前端             | [`SharedRendererDriver.ts`](../src/render/internal/SharedRendererDriver.ts)                                                                                              |
| PipelineHost 与公共 SRP        | [`RenderPipelineHost.ts`](../src/render/internal/RenderPipelineHost.ts)、[`pipeline/`](../src/render/pipeline)                                                           |
| Compute/storage 公共配置       | [`compute/`](../src/render/compute)、[`StorageBuffer.ts`](../src/render/StorageBuffer.ts)、[`storage/`](../src/render/storage)                                           |
| Compute/GPU-driven 运行时      | [`ScriptableComputeDispatch.ts`](../src/render/renderer/ScriptableComputeDispatch.ts)、[`ScriptableGPUDrivenDraw.ts`](../src/render/renderer/ScriptableGPUDrivenDraw.ts) |
| 场景与可见队列                 | [`RenderGraphFramePlan.ts`](../src/render/RenderGraphFramePlan.ts)、[`RenderList.ts`](../src/render/RenderList.ts)                                                       |
| 帧事务                         | [`frame/`](../src/render/frame)                                                                                                                                          |
| RenderGraph                    | [`graph/`](../src/render/graph)                                                                                                                                          |
| Draw/Pass/材质数据库/资源准备  | [`renderer/`](../src/render/renderer)                                                                                                                                    |
| RHI Core                       | [`rhi/core/`](../src/render/rhi/core)                                                                                                                                    |
| RHI Factory                    | [`RHIFactory.ts`](../src/render/rhi/RHIFactory.ts)                                                                                                                       |
| WebGPU 后端                    | [`backends/webgpu/`](../src/render/rhi/backends/webgpu)                                                                                                                  |
| WebGL 2 后端                   | [`backends/webgl2/`](../src/render/rhi/backends/webgl2)                                                                                                                  |

## 9. 两张配图的生成规格

两张配图均通过 Codex 内置 `imagegen` 模式生成，并保存为项目内 PNG。

### 渲染流程图

```text
Use case: infographic-diagram
Asset type: Hilo3d architecture documentation diagram
Primary request: show the current Hilo3d rendering flow from Stage through Shared Renderer, RenderPipelineHost and RenderGraphFrame, then portable RHI, WebGPU/WebGL 2 and GPU/Canvas; include the WebGPU-only compute, storage and GPU-driven raster path without introducing a second renderer or graph
Composition/framing: 16:9 landscape, left-to-right main flow; peer raster, compute, copy/clear, GPU-driven raster and output Pass groups independently connected to one unified RAW/WAR/WAW dependency bus above; shared frame/resource lifecycle lane below
Style/medium: clean vector-like technical infographic, dark navy background, cyan and violet accents, crisp English technical labels
Constraints: accurately show Stage -> Shared Renderer -> RenderPipelineHost -> RenderGraphFrame -> Portable RHI -> WebGPU/WebGL 2; show "Default Forward / Direct Fast Path" and "Scriptable Pipeline / Scene · Compute · GPU-Driven" as two host paths converging into one RenderGraphFrame; associate "ComputeShader (Direct WGSL) -> ComputeKernel -> ComputeRenderPass" with the scriptable path; show RenderGraph inside RenderGraphFrame with Build, Compile, Prepare and Execute; show RenderPass / ComputePass in Portable RHI; show Graphics + Compute, Storage / Indirect and queue.submit() only in WebGPU; show WebGL 2 graphics plus "Compute / Storage / Indirect: fail-closed" rather than an emulation path; include Persistent Targets, StorageBuffer, Submission Fence and Recovery in the shared lifecycle lane; render the labels exactly as "RenderPipelineHost", "RenderGraphFrame", "RenderGraph" and "Portable RHI"; do not show a fixed raster -> compute -> copy order, a second graph, backend-specific SRP branches or any deprecated standalone frame label; no watermark
```

### 渲染优势图

```text
Use case: infographic-diagram
Asset type: Hilo3d architecture advantages infographic
Primary request: summarize six proven advantages of the current rendering architecture: shared dual-backend frontend, clear RHI boundary, validated RenderGraph, low-overhead hot path, submission-safe lifecycle and capability-driven portability
Composition/framing: 16:9 landscape, central Hilo3d architecture hub with six balanced benefit cards
Style/medium: clean vector-like engineering infographic, dark navy background, cyan/blue/violet accents, concise English technical labels
Constraints: use only the six supplied advantages; avoid unverifiable performance numbers; no watermark
```

## Optional Live2D rendering and explicit lists

The [Live2D addon](./LIVE2D.md) supplies ordinary shared-renderer meshes plus a Forward mask
feature. Its mask producers use `createOrderedRendererList()` to select hidden meshes with an exact
draw sequence; scene collection, shader compilation, resource preparation and RHI remain shared.
Core/Framework simulation stays outside the engine dependency graph.

Mesh destruction now releases vertex/index and uniform-buffer cache records when their final
prepared-draw owner detaches. Canonical vertex aliases and buffers shared across meshes/materials
remain valid; ownerless compute/fullscreen accesses retain their explicit lifetime. Native
allocations still retire behind the last submission fence.

Prepared mesh draws retain bounded Shader ownership per semantic role, including the role's distinct
rendering-context variants. Depth, attributes, color, subsurface and motion passes do not evict one
another's reusable modules or pipelines. Material data changes preserve ownership; source-definition
or geometry shader-topology changes replace it, and mesh detachment releases all slots. New
references are retained before old ones are retired. The shared ownership model applies to both
backends; native program deduplication is not a substitute for this lifetime contract.

Sampled textures also belong to a mesh and pass role. For example, preparing motion vectors with no
sampled inputs leaves the forward pass's sky volume resident. Direct, instanced and storage draws
retain incoming sources before releasing the previous set for that role. Each mesh retains at most
16 sampled roles, evicting the oldest on overflow. Replacing the mesh's material or geometry clears
the old sets on the next preparation. Detach releases every set, and shared textures retire only
when their last reference is gone.

WebGL2 detects native context loss at frame/error boundaries even before the browser dispatches
`webglcontextlost`. Loss invalidation is idempotent, abort cleanup retains the lost queue state, and
the eventual DOM event is still prevented so the browser permits restoration. The shared renderer
observes the existing device-loss promise at the next microtask checkpoint; callers handling an
interrupted frame can distinguish that recovery transition from ordinary draw errors.

## Optional WebGPU path-traced previews

The [MuTracer Stage System](./MUTRACER.md) snapshots public scene data after the Hilo frame. An
independent canvas and WebGPU resource set belong to the external tracer. The Stage retains its
normal graph, RHI, camera controls and presentation. No native handles or transient graph resources
cross this boundary. WebGL2 installation fails before loading the tracer. Offline sessions reuse the
same scene adapter and own their own accumulation and disposal. They can sample a fixed animation
pose without installing a Stage System.

## Optional asset streaming

`@hilo/addon-assets` owns HTTP/worker scheduling, versioned texture leases and mip residency. Core
`Renderer.uploadTextures()` uses an upload-only Render Graph pass and the existing mesh processor
texture cache, upload transaction and submission fence. It neither draws nor presents. Texture
identity, allocation replacement, failure rollback and retirement use the shared RHI ownership. The
addon budgets initial uploads, mip changes and replay after device loss. Exact scope and accounting
are in [asset streaming](./ASSET_STREAMING.md).

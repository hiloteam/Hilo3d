# PBR、HDR 与后处理

Alpha.10 的 [MAT1 surfaces](./MAT1_SURFACES.md) 扩展 cloth sheen、薄片漫透和显式开启的profile
SSS。它们复用下述共享材质/光照链，具体组合限制、glTF 状态和预算由该文档维护。

本文记录 Hilo3D 当前 PBR 材质、glTF layered materials、opaque scene
texture 和内置后处理的生产合同。实现仍遵循唯一共享路径：

`shared renderer -> Render Graph -> portable RHI -> WebGPU/WebGL 2`

WebGPU 和 WebGL 2 不维护两套材质或后处理算法；全部 raster shader 仍以 GLSL ES
3.00 为唯一人工源码，WebGPU 产物经 Naga 生成。

Alpha.10 扩展：[PBR decals](./PBR_DECALS.md)
将世界投影的颜色、法线和粗糙度同时应用到lighting/attributes；[透明质量](./TRANSPARENCY.md)
为兼容 Basic/PBR 提供显式 weighted OIT，保持 glass 的排序折射合同。版本边界见
[VERSIONS](./VERSIONS.md)。

## 旧效果不稳定的原因

旧 PBR 的主要问题并不是某一个参数，而是照明、颜色空间和帧编排没有形成完整链路：

| 问题                                                               | 可见结果                                                       |
| ------------------------------------------------------------------ | -------------------------------------------------------------- |
| 较老的 GGX geometry term、简单 Lambert diffuse、无多次散射能量补偿 | 粗糙金属偏黑，高光在粗糙度变化时能量不稳定                     |
| clearcoat 与 base layer 混合不完整                                 | 清漆像额外加亮，而不是有 Fresnel 遮挡的第二层介质              |
| lighting、gamma encode 和材质级 tone mapping 混在同一 shader       | HDR 值过早被压缩或截断，Bloom 拿不到真实高亮                   |
| point/spot light 存在远距离能量下限，range 边界不平滑              | 灯光在远处不自然地残留，边界容易出现亮度断层                   |
| scene color 不可供透明材质读取                                     | transmission/volume 无法看到已渲染的不透明背景                 |
| 示例自行组织多张 RenderTarget 和分离 Gaussian blur                 | Bloom 尺寸、能量、resize、双后端与资源生命周期都不属于引擎合同 |

环境光照仍需要应用提供预过滤 specular environment、diffuse irradiance/SH 和 BRDF
LUT。引擎不会把任意普通图片假装成已卷积的 IBL；缺少这些输入时，材质只能获得场景中的直接光和 ambient
light。

## 当前 PBR 光照

共享 PBR shader 使用：

- perceptual roughness 到 GGX alpha 的平方映射；
- height-correlated Smith-GGX visibility；
- Schlick Fresnel 和 Burley diffuse；
- dielectric F0 从 IOR 推导，默认 IOR 1.5 对应约 4% 正入射反射率；
- 基于 Belcour/Barla 近似的薄膜干涉 Fresnel：以纳米厚度和薄膜 IOR 做解析光谱积分，并用最大 RGB 反射率约束 base
  layer 能量；
- anisotropic GGX distribution/visibility，并从 tangent direction、rotation 与强度组合各向异性轴；
- split-sum specular IBL、粗糙表面的能量补偿、specular AO 与 horizon occlusion；
- 带独立 roughness/normal 的 dielectric clearcoat layer，base layer 按 clearcoat Fresnel 衰减；
- rectangular area
  light 保留 LTC 积分，并拆分 diffuse/specular 贡献以正确参与 transmission 和 clearcoat 分层；
- inverse-square punctual light attenuation、近距离稳定下限、平滑有限 range 和平滑 spot cone；
- 线性 HDR attachment 输出；材质 Shader 不执行 gamma encode、exposure 或 tone
  mapping，显示变换只在后处理末端发生。

普通 normal map 始终在 tangent space 中应用 `normalScale`，再变换到 view
space；它是 MaterialBlock 的运行时参数，不依赖额外 shader feature。`normalScale: 0`
恢复几何法线，并同时影响 forward 光照与 material-attributes 中供 SSR/GTAO 使用的 normal。

## glTF layered material 扩展

`GLTFParser` 原生解析以下扩展，并把所有引用纹理加入资源预加载集合：

- `KHR_materials_anisotropy`
    - `anisotropyStrength`
    - `anisotropyRotation`
    - `anisotropyTexture`：RG direction、B strength
- `KHR_materials_clearcoat`
    - factor、roughness、normal 及三张可选纹理
    - clearcoat normal texture 的 `scale`
- `KHR_materials_transmission`
    - factor 与 R-channel texture
- `KHR_materials_volume`
    - thickness factor、G-channel texture、attenuation distance/color
- `KHR_materials_ior`
    - volume refraction 使用的 index of refraction；没有扩展时为 1.5
- `KHR_materials_iridescence`
    - factor、thin-film IOR、最小/最大纳米厚度
    - R-channel intensity texture 与 G-channel thickness texture

标准定义为有限区间的 factor 会在加载时校验，而不是把无效资产静默 clamp。材质 shader 仍会做最终数值保护，避免应用运行时修改导致 NaN/Inf 扩散。

## Opaque scene texture

`ForwardRenderPipelineFactory({ opaqueTexture: true })` 将前向场景拆成两个 renderer list：

```text
opaque scene pass
  -> exact scene-color copy
  -> transparent scene pass (u_opaqueTexture)
```

copy 是 Render Graph 中显式声明的 `TextureCopyPass`，不是同一 attachment 的读写 feedback。需要 scene
color 的 PBR draw 即使使用 opaque compositing，也由 `forwardQueue` 放入 after-opaque renderer
list，并在 graph prepare 阶段获得 frame-lifetime scene texture bind
group；普通材质不承担该 binding。WebGPU 使用固定 group 3 texture/sampler pair，custom uniform
block 从 group 3 binding 2 开始；WebGL 2 使用同一 reflection 计划映射 combined
sampler。同一 transparent pass 内的所有 transmission shader variant 共用 renderer-owned canonical
group 3 layout，避免不同 glTF 材质排列各自创建 native layout 后无法绑定同一 opaque scene texture。

材质 texture slot 的 encoding 同时覆盖 2D、cube 与 environment sampling。示例的默认环境来自 Poly
Haven 的 CC0
[Photo Studio Loft Hall](https://polyhaven.com/a/photo_studio_loft_hall)，由同一 HDR 源离线烘焙 cosine-convolved
diffuse 和 GGX-prefiltered specular mip chain。烘焙脚本为
[`bake-example-environment.ts`](../scripts/bake-example-environment.ts)，来源、校验值与烘焙参数见[资产说明](../examples/image/environment/photo-studio-loft-hall/README.md)。运行时只加载本地资产。

漫反射 cube 储存 sRGB irradiance（alpha 固定为 1）；specular
cube 使用 RGBD 储存扩展范围的 sRGB 值，shader 先除以 D 再解码到线性 radiance。两后端不依赖 external-image
upload 的隐式颜色转换。可见背景与照明分别预过滤：背景 PNG 从同一室内 HDR 做球面模糊与显示压缩，保留窗户和房间的明暗层次，并显式使用 sRGB
texture format；材质反射仍使用独立的完整 GGX mip chain。这种背景与反射分开的配置参考
[Sketchfab 的 environment blur](https://sketchfab.com/developers/viewer/functions)，使用可再分发的 CC0 源资产。共享示例灯光为偏暖主光与少量冷色 ambient
fill；PBR 有 diffuse IBL 时遵循现有材质合同，不额外叠加 ambient。Quick
Start 复用这套灯光，并使用中性地台与方向光阴影。

`createExampleContext()` 和 Quick Start 默认通过 `rgba16float` scene color 与 `ColorUber` 的 PBR
Neutral tone mapping（曝光 -0.15 EV）显示，保留明亮反射的层次。示例显式传入的 `stage.renderPipeline`
仍优先，独立设计的光照和后处理由各页面配置。物理、GTAO、SSR、SSGI 和贴图释放示例也使用同一套环境资产；球谐示例使用同一旋转与曝光下烘焙的 SH 系数。

离屏纹理、MRT、MSAA resolve、逐 pass 后处理、生命游戏数据反馈与 ShaderToy 示例显式使用普通
`ForwardRenderPipelineFactory`，避免展示用的色调映射或 sRGB 转换污染中间数据、重复处理已有显示变换。

Transmission 使用投影后的 screen-space refraction
ray；volume 根据折射方向修正光程，再用 Beer-Lambert attenuation 处理吸收。它是屏幕空间实现，因此：

- 只能折射 opaque copy 中已经存在的内容；
- 屏幕外 ray 会 clamp 到可见边界；
- 不解决多层透明物体互相折射、离屏内容、色散或真实多次内部反射。

这些限制是显式的最低实现边界，不会通过 backend 私有 framebuffer 抓取绕过 Render Graph。

## 内置 GTAO

`GroundTruthAmbientOcclusion` 是 `before-opaque` feature。普通 Forward 在 WebGPU 与 WebGL
2 上先记录共享 `depth-only`、`material-attributes` 与 `motion-vector` semantic
pass，再以可配置的旋转 slice 和 sparse sample 搜索 view-space horizon。当前 public
budget 提供 low/medium/high/ultra
preset、2/3/4/6/8 个 slice 与每侧 3/4/5/6/8/10/12 个 sample。每条 view-relative
slice 双向搜索 horizon，再对 projected normal hemisphere 做 analytic visible-arc
integral；主尺度和 contact 尺度独立合成，并输出可见 arc 的 bent-normal 一阶矩。半分辨率结果包含 signed-octahedral
bent normal、ambient visibility 与 logarithmic view depth，随后经过 closest-depth motion
selection、depth/normal rejection、variance clip、两级 joint bilateral filter 和有界 depth/normal
upsample。普通、reversed 与 renderer log-depth 都使用显式 view-position reconstruction 合同。

full-resolution GTAO 通过 graph-prepare 后的 pass-global texture 进入 opaque PBR。它以 bent
normal 查询 diffuse environment，应用 base-color-aware multi-bounce diffuse
visibility，并以 bent-normal cone、reflection direction 和 roughness 约束 specular IBL/SSR
fallback；direct
light、shadow 和 emission 不乘 visibility。默认关闭时不创建 prepass、transient、history 或材质 shader
variant。Clustered Forward+ 复用同一个 GTAO controller 与 GPU Scene attributes，并要求同时启用
`temporalAA` 以复用融合的 motion/log-depth 和 camera-cut
validity。普通 Forward 明确支持双后端；Clustered 本身仍是 WebGPU high-end
profile。完整 packing、失效条件、参数和边界见
[`GROUND_TRUTH_AMBIENT_OCCLUSION.md`](./GROUND_TRUTH_AMBIENT_OCCLUSION.md)。

## 内置 Screen-space global illumination

`ScreenSpaceGlobalIllumination` 是 `after-opaque` feature。它复用 GTAO 已发布的
`material-attributes` 与 motion/log-depth；未启用 GTAO 时按需记录同一 material semantic
pass。可配置的 4/6/8/12 条 view-space hemisphere ray 各执行 6/8/10/12 次显式 LOD
depth/radiance 采样，再以 hit thickness、距离/屏幕边缘、receiver/emitter cosine 与 firefly
clamp 得到线性 HDR diffuse radiance。半分辨率默认结果经过 submission-aware motion/depth/normal
rejection、3×3 YCoCg variance clip、1–3 级 depth/normal/luminance-aware a-trous filter 和 bilateral
upsample。

SSGI 在线性 HDR opaque color 上加法合成，随后才执行 transparent、Bloom 和 Color
Uber。普通 Forward 明确支持 WebGPU 与 WebGL 2；Clustered Forward+ 复用同一 controller 和 GPU Scene
attributes，并要求同时启用
`temporalAA`。默认关闭时不创建 attribute、motion、trace、history、filter 或 composite。当前不追踪透明/屏幕外/被遮挡 geometry，也不提供 probe/BVH
fallback；完整 quality budget、packing、生命周期和边界见
[`SCREEN_SPACE_GLOBAL_ILLUMINATION.md`](./SCREEN_SPACE_GLOBAL_ILLUMINATION.md)。

## 内置 TemporalAA

`TemporalAA` 是可选的 `after-opaque` feature。它先用内置材质的 `motion-vector` semantic
pass 把 opaque/masked 的 current-to-previous UV velocity、expected previous
log-view-depth 与 current log-view-depth 写入 single-sample `rgba16float`，并在第二个single-sample
`r8unorm` MRT 写 `MaterialInstance.temporalReactiveFactor`。默认 `renderScale=1`
使用原生分辨率；0.5–1 的固定或动态 sub-native scale 会让 opaque scene
color/depth/motion 在内部尺寸渲染，再用 16-tap
Catmull-Rom 重建当前颜色。resolve 使用上一帧 output-resolution `rgba16float` color history 与
`r32float` log-view-depth history 做 reprojection、保守 2×2 relative-depth disocclusion、YCoCg 3×3
variance clipping、motion/luminance-reactive history
weight 和只作用于输出的轻量 sharpen；未经 sharpen 的 resolved
color 才回写 history，避免逐帧反馈过锐。authored mask 在 resolve 前做 3×3 max
dilation，并与 luminance
heuristic 取最大值，因此高亮 emissive、程序化 shading 或频繁变化的表面可显式降低 history，而不需要改变 motion
ABI。history 双缓冲只在有效 submission 后轮换；camera
cut、显著 projection 变化、resize、显隐间断、显式 transform invalidation 和 device
recovery 会让下一帧重新初始化，失败帧保留上一份已提交 history 和 jitter index。

Camera 同时维护 jittered raster projection 与 non-jittered CPU
projection；frustum、picking、project/unproject 不读取 jitter。TAA/TAAU
resolve 先处理 opaque 结果；TAAU 同时重建 full-resolution
depth。存在后续 transparent/transmission 或 GPU
contribution 时，共享管线重建稳定 output 栅格上的 opaque
depth，并以无 jitter 的相机快照绘制这些后续内容。透明像素不写回 opaque
motion/reactive，不复活旧透明颜色，最后 Bloom 消费完整线性 HDR 颜色。重建深度使用对应 internal
texel；带 stencil 的目标会在 TAAU 输出深度上把 stencil 清零，因此依赖 opaque
stencil 值的透明自定义 pass 应保持 `renderScale=1`。

`dynamicResolution` 是 WebGPU `timestamp-query` gated 的显式配置。它异步汇总 Render Graph
render/compute pass GPU duration，以 EWMA、迟滞、量化 `scaleStep`、warmup 和 settling window 在
`minScale`/`maxScale` 内调节；无可用、失败或饱和 sample 时保持当前比例，不回退到 CPU frame
time。比例变化在下一帧同步更新 scene color/depth/motion/reactive、Hi-Z、cluster
viewport、GTAO/SSGI/SSR、volumetric 与 atmosphere/cloud extent，并 fail
closed 地重建尺寸相关 history。TAA color/depth history、稳定 transparent/particle composition、UI
composition 和 presentation 始终保持 output resolution。使用 dynamic resolution 的 Forward
feature 可通过 `TemporalAA.readDynamicResolutionDiagnostics()`
读取单 renderer 的当前比例与平滑 GPU 时间；Clustered 路径在 `readDiagnostics()` 返回相同字段。

```ts
const temporalAA = new TemporalAA({
    dynamicResolution: {
        minScale: 0.6,
        maxScale: 1,
        targetFrameTimeMs: 16.667,
        hysteresis: 0.1,
        scaleStep: 0.05
    }
});
const emissiveMaterial = new PBRMaterial({ temporalReactiveFactor: 0.85 });
// After a Renderer using temporalAA has been created and rendered:
const diagnostics = temporalAA.readDynamicResolutionDiagnostics();
```

同一个 `TemporalAA` feature 同时挂到零个或多个 live
Renderer 时 diagnostics 读取会 fail-fast，避免把多个 device 的比例混为一个值。自定义 motion
shader 若需要 authored mask，应在 `HILO_TEMPORAL_REACTIVE_MASK` 变体显式声明并写 location
1；未写的像素保留 clear-zero policy。

`ClusteredForwardPlusPipelineFactory` 通过 `temporalAA` 显式 opt-in 同一 resolve。GPU
Scene 把 motion/depth 输出融合到已有 depth prepass，并用双缓冲 object
visibility 防止 Hi-Z/frustum 剔除后重现的物体读取陈旧 velocity；ordinary Forward fallback
opaque 在 resolve 前参与 color、depth 和 motion，transparent
fallback 在 resolve 后合成。未启用时不分配 visibility-history
buffer，也不执行对应 clear/write，保持默认 Clustered 路径无 TAA 带宽成本。

## 内置 Screen-space reflections

`ClusteredForwardPlusPipelineFactory.screenSpaceReflections` 显式启用 WebGPU high-end Hi-Z
SSR，并要求同时启用 `hiZ` 与 `temporalAA`。GPU Scene opaque PBR 在 color MRT 写 view
normal、roughness、receiver/metallic、view-dependent reflection response 和已有 environment/probe
specular baseline；ordinary Forward opaque PBR 通过同一 `material-attributes` semantic
pass 补写。attributes 使用 `rgba8unorm`，两个 reflection MRT 优先使用 `rg11b10ufloat`。8×8
response-aware receiver classification 先写 tile mask，再以 coherent prefix compaction 生成 active
list，并在 GPU 上转换成单维不超过 65,535 的二维 indirect dispatch；current-frame RG32F min/max
Hi-Z 由 indirect 低粗糙度确定性镜面与每帧四条 32-phase rotated low-discrepancy visible-GGX
coarse-to-fine trace，四级 HDR radiance cone 近似粗糙反射，并执行 refined depth、hit-normal
facing 和 uncertainty validation。

SSR 同时评估 receiver 与 reflection-hit motion domain 的 history candidate，加上真实 previous
normal/roughness/depth、reflection response/packed material、reactive mask、YCoCg variance/firefly
clamp 和 roughness-adaptive sample count 做 reprojection/reject；confidence
reconstruction、variance-guided stability、bounded residual-coverage cleanup 与 full-resolution
resolve 完成 hole fill。最终 additive delta 为
`gate * intensity * SSR - gate * confidence * fallback`，低 confidence 通过 smoothstep 淡回 forward
baseline，因此 intensity 不会缩放 fallback removal；ordinary Forward baseline 与主 PBR 使用相同 GTAO
visibility 和 iridescence 参数，之后再进入 TAA/TAAU。camera cut、camera identity、projection/depth
convention、resize、失败 submission 与 device
recovery 都遵守 history 初始化/回滚合同。默认关闭时没有 attribute、trace、cone 或 history 成本。屏幕外和完全遮挡内容保留 forward
environment/probe fallback；当前没有 BVH/SDF fallback。完整参数、packing 和证据见
[`SCREEN_SPACE_REFLECTIONS.md`](./SCREEN_SPACE_REFLECTIONS.md)。

`ClusteredForwardPlusPipelineFactory.volumetricLighting`
可在 SSR 之后、TAA/TAAU 之前注入 directional/point/spot light、height fog 和 local fog
volume。它逐列预积分 froxel，再根据 opaque
depth 以常数次 atlas 读取重建体积结果。合成严格使用线性 HDR 的
`scene * transmittance + scattering`；因此后续 Bloom 能读取真实体积高光，Color Uber/display
transform 不会提前压缩光束。transparent 继续在 opaque temporal
resolve 之后组合，不写入当前体积 history。完整数据、screen-space visibility 与生命周期边界见
[`VOLUMETRIC_LIGHTING.md`](./VOLUMETRIC_LIGHTING.md)。

## 内置 Bloom

在透明绘制和 Bloom 之间，`PostProcessRenderPipelineFactory.lens`
可以读取 HDR 颜色、深度与已有运动向量，在一个全屏 pass 内完成景深、快门模糊、屏幕轮廓、线性色彩立方体和相机区域混合。配置方式见[风栖湖](./OUTDOOR_RENDERING.md)。

`Bloom` 是 `after-transparent` forward feature，在线性 `rgba16float` scene color 上执行：

1. soft-knee threshold 与 firefly clamp；
2. 半分辨率 13-tap Karis 加权预滤波；
3. 有界 half-resolution 13-tap downsample pyramid；
4. 从最粗层向上执行 9-tap tent upsample，并用 `scatter` 控制跨尺度扩散；
5. tone mapping 之前在线性 HDR 中 additive composite。

Karis 权重会除以累计权重，因此恒定高亮保持能量，不会因为 firefly 抑制而把整张 Bloom 直接 tone-map。Pyramid
level 根据输出尺寸、`maxLevels` 和 `minResolution` 每帧确定，所有 transient texture 由 Render
Graph 分配和回收。

## Color Uber

`ColorUber` 是最终的 `after-post-process` display transform。一个 fullscreen pass 按顺序完成：

- exposure；
- LMS white balance；
- color filter 与 contrast；
- channel mixer；
- lift/gamma/gain；
- hue shift 与 saturation；
- PBR Neutral、ACES fitted、Reinhard 或 no tone mapping；
- aspect-correct vignette；
- 精确 linear-to-sRGB；
- display-space 8-bit dithering。

默认 tone mapper 是 Khronos PBR Neutral，避免高亮压缩时过度 hue shift。Bloom 必须在 Color
Uber 之前，不能在 sRGB/tone-mapped 结果上模糊。Forward feature 资源显式携带 `linear`/`srgb`
编码；Color Uber 将结果标记为 `srgb`，最终 surface output 因而不会再次转换。未启用 Color
Uber 时，默认 Forward output pass 负责唯一一次准确的 linear-to-sRGB
transfer。手动呈现 RenderTarget 时同样默认输入为线性；自定义 pipeline 若已输出 display-referred
sRGB，必须在 `present()` 或 `setRenderTarget()` 的 presentation options 中声明
`colorEncoding: 'srgb'`，从而使用无二次转换的 passthrough。

## Auto exposure 与 filmic

`ColorUber.exposure` 是手动 EV compensation。可选 `AutoExposure` 已实现 WebGPU GPU
histogram、percentile metering、明暗不同速度的 eye adaptation 与 submission-aware exposure history；
`ColorUber` 同时支持 `filmic` 及 slope/toe/shoulder/blackClip/whiteClip 参数。默认 tone mapper 仍为
`pbr-neutral`。详见
[曝光与天气合同](./PHYSICAL_ATMOSPHERE_AND_WEATHER.md#histogram-exposure-and-filmic-display)。

在 `PostProcessRenderPipelineFactory` 中显式传入 `autoExposure: {}` 启用；未传入时不创建曝光 compute
pass 或 history。自动曝光在 Bloom 后统计线性 HDR 颜色，在 ColorUber 前应用，随后执行手动 EV
compensation 与 display transform。自行组合 Forward
features 时保持同样的顺序。AutoExposure 声明 compute/storage requirements，因此会把 `auto`
限定到兼容 WebGPU，显式 WebGL2 会在创建阶段失败；没有 CPU 曝光模拟。普通固定曝光和 filmic
raster 仍支持两后端。

```ts
const pipeline = new Hilo3d.PostProcessRenderPipelineFactory({
    autoExposure: {},
    bloom: { intensity: 0.8 },
    colorUber: { exposure: 0, toneMapping: 'filmic', filmicSlope: 1 }
});
```

## 推荐用法

完整 HDR 管线使用 `PostProcessRenderPipelineFactory`：

```ts
const stage = await Hilo3d.Stage.create({
    backend: 'auto',
    camera,
    container,
    renderPipeline: new Hilo3d.PostProcessRenderPipelineFactory({
        groundTruthAmbientOcclusion: {
            resolutionScale: 0.5,
            radius: 2,
            directionCount: 6,
            stepCount: 4
        },
        screenSpaceGlobalIllumination: {
            resolutionScale: 0.5,
            rayCount: 8,
            stepCount: 8,
            denoisePasses: 3
        },
        temporalAA: {},
        bloom: {
            threshold: 1,
            knee: 0.5,
            intensity: 0.8,
            scatter: 0.7
        },
        colorUber: {
            exposure: 0,
            toneMapping: 'pbr-neutral',
            dithering: true
        },
        opaqueTexture: true
    })
});
```

该 factory 固定 attachment-zero scene color 为 `rgba16float`，默认启用 Bloom、Color Uber 和 opaque
texture；GTAO、SSGI 与 `temporalAA` 都需要显式提供配置启用。需要自行组合时，也可以把
`GroundTruthAmbientOcclusion`/`ScreenSpaceGlobalIllumination`/`TemporalAA`/`Bloom`/`ColorUber` 作为
`ForwardRenderPipelineFactory.features`
使用；调用方必须保证 GTAO 位于 opaque 前、SSGI/TemporalAA 位于 opaque 后和 transparent 前、Bloom 输入仍是线性 HDR 格式，并让 Color
Uber 位于所有 HDR effect 之后。

维护示例覆盖基础参数矩阵、layered material API、真实 glTF 资产路径与 screen-space lighting：

- [`pbr2.html`](../examples/pbr2.html) 使用单层 30-sample
  matrix 展示 metallic/roughness 响应，并在窄视口缩放、平移 scene grid，避免 UI 遮挡材质样本；
- [`pbr_layered_materials.html`](../examples/pbr_layered_materials.html)
  可实时开关 anisotropy、clearcoat 与 transmission，画面同时使用 volume attenuation、opaque
  texture、Bloom 和 Color Uber；
- [`ground_truth_ambient_occlusion.html`](../examples/ground_truth_ambient_occlusion.html)
  使用本地 dragon
  glTF 与程序化博物馆建筑，同机位 on/off 对照展示龙鳞、石台与壁龛接触处的 visibility，并可显式选择 WebGPU/WebGL
  2。
- [`screen_space_global_illumination_chapel.html`](../examples/screen_space_global_illumination_chapel.html)
  使用程序化粗野主义礼拜堂和同机位 on/off 对照，展示 cyan/vermilion/violet 发光窗在石材、长椅、柱列与祭坛球体上的 diffuse
  color transport，并可显式选择 WebGPU/WebGL 2。
- [`gltf_material_extensions.html`](../examples/gltf_material_extensions.html) 可切换 Khronos glTF
  Sample Assets 中的 Anisotropy Barn Lamp、Clearcoat Wicker 和 Dragon
  Attenuation，以及带动画、薄膜干涉和体积折射的 Iridescent Dish with
  Olives。模型许可与 SHA-256 记录在
  [`examples/models/KhronosPBR/ATTRIBUTION.md`](../examples/models/KhronosPBR/ATTRIBUTION.md)。

共享 example 环境通过 [`defaultEnvironment.ts`](../examples/shared/defaultEnvironment.ts)
加载同一套 Photo Studio Loft Hall
IBL 与模糊室内背景。漫反射、镜面反射与球谐系数使用一致的源方向和能量归一化，旧摄影棚资产与 runtime
procedural studio 已移除。image-release 专项页面仍通过 `CubeTextureLoader`
加载六张本地 PNG，并验证 CPU image release；仅需 IBL 的场景不加载天空背景。

## 验证要求

改动 PBR、TemporalAA、Bloom、Color Uber 或 scene texture ABI 时至少需要：

- WebGL 2 GLSL compile/link；
- Naga GLSL -> WGSL 转换；
- 真实 WebGPU shader module/pipeline；
- Render Graph dependency/copy validation；
- WebGL 2 与 WebGPU 的 transmissive PBR + post-processing browser render；
- public API report、TypeDoc、类型测试和 example build。

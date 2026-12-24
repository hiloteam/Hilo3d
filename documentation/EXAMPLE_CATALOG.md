# 示例目录整理

核对日期：2026-12-12。页面和后端数量见[目录合同](../test/ui/example-paths.contract.ts)。

## 整理结果

- 目录改为逐项审阅的元数据，删除文件名正则分类、自动拼标题和通用套话。新增页面仍由递归 HTML 扫描发现，缺少说明会直接报错。
- 画廊默认以 Highlights 展示精选示例。All
  examples 包含独立教学场景与诊断页，主题和兼容性筛选都作用于当前集合。侧栏按主题分组，Quick
  Start 下方的 Explore more 按 `examples/shared/catalog.ts` 中的 `HIGHLIGHT_IDS`
  顺序推荐，跳过当前场景和被筛选掉的条目。
- 精选优先展示打开后就能看懂、便于互动且能体现不同引擎能力的场景。推荐栏从首页的浮光水母、事件视界和萤火莲池开始，接着可以弹奏钢琴或点击水晶蝴蝶。材质参数对照、模型查看器和专项测试可以在 All
  examples 中查找。
- 每个场景对应一张从实际运行画面截取的 WebP 预览，保存在
  `examples/previews/`，以场景 ID 命名并将路径分隔符替换为连字符。更新场景构图时同步更新预览。列表按需加载图片，只有选中场景会创建渲染上下文。
- Quick
  Start 使用发光拼图立方体演示基础场景搭建，底部提供横向精选入口。动画混合使用草地上的兔子展示步态和动作叠加。几何示例用莫比乌斯带、折纸星和机械花分别展示顶点颜色、动态更新和几何合并。矩形光与点光示例分别使用金属光圈和萤火莲池。
- 将计算渲染、后处理与离屏渲染分开；纠正深度纹理、法线贴图、相机辅助线、GTAO 验收等错分项。
- 合并重复的教学页面。Canvas 动画并入 动态纹理，独立 UBO 页面并入自定义 Shader，最小 PBR 加载并入 glTF
  Loader，后端名称显示由共享 Stats 承担。按实际能力和回归覆盖评估增删，不为旧 URL 保留重复页面。
- 删除未被入口、脚本或测试引用的 `NormalTangentHelper.ts` 和
  `postalUi.ts`；保留仍被场景引用的模型、纹理及来源说明。
- 去掉旧页面禁止用户缩放的 viewport 参数，明确基础页面标题。动态缓冲示例改由场景更新推进，删除独立的定时器。
- 静态构建删除 Blender 创作源文件的复制路径，运行时资产保留；仓库中的原始创作文件与授权说明保留。
- 按 `/`
  搜索，列表聚焦时按上下方向键切换。底部可以逐项浏览筛选结果、重新加载、复制当前链接或展开场景。手机使用抽屉导航，支持键盘操作。URL 保留筛选条件并支持前进后退。旧画廊书签
  `#spotLight` 与 `#loader/loader_progress` 会打开合并后的场景。

Atelier 归入 Lighting & shadows，采用 WebGPU-only 能力边界。

新增 Audio 主题及精选
[NOCTURNE — 魔法钢琴](../examples/audio_piano.html)，在月夜湖面上弹奏带星图镶饰的三角钢琴。青蓝光丝和星尘从各自的琴键升起，星云、五线谱与水面倒影随演奏亮起，高低音改变天空中光照的位置。示例展示程序化着色器、空间声源和立体声卷积混响，也支持导入仅在页面内存中处理的本地 MIDI 曲谱。默认演奏用户提供并确认可使用的
[Call of Silence 钢琴 PDF](../examples/audio/call-of-silence.pdf)
转录曲谱，保留双手声部、69 小节与延音线，采用 84
BPM。琴键光效的灵感来自何同学的魔法钢琴。按住时光羽持续生长，松键后渐暗，静默时保留月色与萤火。声音经用户手势启动，渲染支持 WebGL
2 与 WebGPU。

[雨后茶寮 / After the rain](../examples/rain_tea_garden.html) 将 Blender
MCP 创作的清新日漫庭院与动态 GI、共享阴影体积光、落花贴花和加权透明组合在同一场景，提供晨光与薄暮两种光照。归入 Lighting
& shadows，明确要求 WebGPU。概念图、资产路径、交互与验证边界见[案例说明](./RAIN_TEA_GARDEN.md)。

[STRATA / 风蚀石庭](../examples/meshlet_strata.html)
将 Blender 创作的暖色砂岩环庭与分层浮雕用于展示 meshlet 几何和真实分页流送。Overview、Passage、Surface 三个镜头从远景轮廓推进到近处表面，Adaptive
/ Coarse 与流送开关允许观察页面请求和 CPU/GPU 计数变化。归入 Render targets &
passes，作为 WebGPU-only 精选；格式和功能边界见[meshlet 几何合同](./MESHLET_GEOMETRY.md)。

[Tidepost Harbor / 潮汐邮港](../examples/tidepost_harbor.html)
将港口分成西码头、灯塔与东船坞。远处使用常驻的完整代理模型，靠近时按屏幕误差加载对应分区的精细模型。可以用相机预设或自由绕行检查细节切换，在 Cell
residency 面板查看分区状态与已加载的细节字节数。该示例使用 WebGL2 和 WebGPU 共享的 Forward 路径。

[Pelagia / 浮光水母](../examples/gaussian_splatting.html)
是 WebGPU 高斯泼溅互动展品。点云组成水母的伞盖、口腕和触须，可切换三种配色和点云视图。贝壳扫描和本地 PLY、SPLAT、SPZ 保留中性显示，详见[高斯泼溅合同](./GAUSSIAN_SPLATTING.md)。

## 相似示例的保留理由

| 示例组                                                                               | 不同用途                                                                                                         |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `geometry_dynamic` / `geometry_dynamic2`                                             | 单顶点变形与整个顶点/索引/法线缓冲替换；分别明确命名为 Dynamic Vertex Deformation / Dynamic Buffer Replacement。 |
| `loader/glTF_loader` / `pbr2` / `pbr_layered_materials` / `gltf_material_extensions` | glTF PBR 加载与相机选择、基础材质参数实验、引擎原生分层材质、标准 glTF 扩展资产。                                |
| `animation` / `custom_anim_state` / `2d_sprite_animation`                            | 动画混合、自定义 UV 状态绑定、SpriteFrame 精灵动画。                                                             |
| `raycast` / `mesh_picker`                                                            | 前者展示 CPU 射线命中、指针事件与投影，后者展示 GPU 对象 ID 拾取及组合选择。                                     |
| `ground_truth_ambient_occlusion` / `gtao_acceptance_lab`                             | 展示场景与确定性验收夹具；后者从精选移入诊断主题。                                                               |
| `snow` / `compute_particles` / `particle_*`                                          | 底层实例属性、WebGPU compute、独立粒子 addon；不相互替代。                                                       |
| `index.html` / `list.html`                                                           | 兼容入口重定向与实际画廊；保留查询参数和锚点。                                                                   |

## 删除与覆盖迁移

| 删除项                                         | 保留位置与覆盖                                                                                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mouse_event`、`raycast_node`                  | `raycast` 在水晶蝴蝶的翅片上展示悬停、命中点投影以及沿射线依次响应的节点。                                                                                                                                          |
| `texture_data`、`update_sub_texture`           | `canvas_texture` 通过同一张行星插画展示类型化像素数据、整张 Canvas 上传和水面局部更新。                                                                                                                             |
| `MultiSampledRenderbuffers`                    | `renderTarget` 以同一风轮对比单采样与四倍 MSAA 离屏结果，提供像素缩放。                                                                                                                                             |
| `sRGB`                                         | `uv_map` 可在同一图集上切换颜色解码与 UV 线框。                                                                                                                                                                     |
| `fog`、`frustum_test`                          | `geometry_primitives` 与 `quickStart` 展示距离雾，`cameraHelper` 同时显示第二台相机的视锥与实际视野。                                                                                                               |
| `loader/glTF_clone`                            | `local_reflections_gallery` 克隆 glTF 节点用于反射采集，去掉随机散布副本页。                                                                                                                                        |
| `transparent`、`gltf_light`                    | `loader/glTF_loader` 提供 AlphaBlendModeTest 和 PunctualLights，后者使用原有 `light.gltf` 照亮球体。                                                                                                                |
| `texture_image_release`、`resourceManagerTest` | 释放图像和销毁共享几何体属于内部回归，迁至 `test/ui/fixtures/resourceManagerTest`，由双后端页面测试检查实际绘制和销毁后的画面。公开资源示例使用 `asset_streaming`。                                                 |
| `spotLight.html/.ts`                           | `shadow` 在同一座庭院里切换日光、双聚光灯或组合照明，可调光锥边缘并比较投影。                                                                                                                                       |
| `loader/loader_progress.html/.ts`              | `loader/glTF_loader` 显示资源传输进度并等待模型就绪，`mesh_picker` 支持按住 Shift 多选部件。                                                                                                                        |
| `canvas_texture_animation.html/.ts`            | `canvas_texture` 保留 Canvas 2D → 源纹理 → 平面材质的同一路径；两页仅绘画内容不同。保留的星球插画将绘画限制在 30 Hz，并显式标记 dirty，只在内容变化后上传，继续进入完整双后端页面矩阵。                             |
| `uniformBufferObject.html/.ts`                 | `shader_material` 已包含注册 std140 layout、复用两个 UniformBuffer、每帧更新参数和矩阵，以及独立 sampler；补充布局对齐和上传说明后继续进入双后端页面矩阵。                                                          |
| `pbr.html/.ts`                                 | BoomBox 加入 `loader/glTF_loader` 的模型列表；该页双后端测试使用 `model=BoomBox`，保留 ORM、法线与自发光资产加载路径。页面默认仍为 Tmall，glTF Viewer 和 glTF Loader继续覆盖 Tmall。保留 BoomBox 的模型和原始纹理。 |
| `webgl_support.html/.ts`                       | 原页面没有探测能力，仅在创建成功后显示选中的后端；该信息已由共享 Stats 显示。显式后端选择、启动失败与不允许混用后端的合同保留在共享初始化及完整浏览器矩阵。                                                         |

自动发现仍覆盖所有 HTML，目录合同独立核对页面身份、元数据与完整后端组合。各后端的页面数量由[目录合同](../test/ui/example-paths.contract.ts)从审阅过的入口和后端约束推导。

## 运行时维护

- 通用页面使用 `createExampleContext`；需要自行配置灯光、后处理和诊断的页面可使用
  `createExampleStage`。创建前建立页面所有权，初始化取消时释放迟到的 Stage。
- `pagehide.persisted` 暂停调度并保留资源，`pageshow.persisted`
  恢复原有启动/暂停意图；最终退出先停止ticker，再执行 `onDispose`
  场景清理，最后释放 Stage。模型、动画、离屏目标、事件监听和媒体源由所属页面登记清理。
- 异步模型替换、纹理加载和 GPU
  readback 在发布结果前检查所属页面或请求代次；最终销毁后的回调不能重新启动渲染。后处理 kernel 对比串行执行，视频解码、网格创建和自动播放授权分别处理。
- 动态纹理最多每秒重绘/标记上传 30 次；场景仍独立渲染。重复材质、粒子/物理临时数组复用，路径标记只在路径变化时更新；诊断读数和 DOM按需更新，保留真实渲染及交互测试。
- 自定义图像 shader 使用 `hiloTextureUV`；屏幕预览由内置 `screen.vert`
  完成一次 render-target 转换。新增合同覆盖源代码边界和真实 Naga 翻译，双后端编译、管线创建和方向性像素检查仍由浏览器矩阵负责。

## 全量用途清单

下表由 `npm run docs:sync` 从 catalog 生成；人工保留/清理理由维护在前文。新增/删除页面以
`examples/shared/catalog.ts`
与自动合同为准。“精选”代表默认推荐入口，“保留”代表完整目录中的专题示例；所有页面仍受原有后端测试矩阵约束。

<!-- catalog -->

| 页面                                                                                                | 处理 | 主题            | 用途                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | ---- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [quickStart](../examples/quickStart.html)                                                           | 精选 | getting-started | Build a floating puzzle cube with a perspective camera, glossy PBR tiles and a glowing core.                                                                                                                    |
| [2d_text](../examples/2d_text.html)                                                                 | 保留 | 2d              | Rasterize styled multiline Canvas text only when content changes, then render and click it as Sprite UI.                                                                                                        |
| [2d_sprite_animation](../examples/2d_sprite_animation.html)                                         | 精选 | 2d              | Explore a painted celestial garden with an eight-frame moth, frame scrubbing, tint, scale, reflections, and three-camera 2D/3D composition.                                                                     |
| [2d_sorting_town](../examples/2d_sorting_town.html)                                                 | 精选 | 2d              | Guide an A* courier through an ImageGen-authored pixel town while foot-Y ordering keeps buildings, trees, and the walker correctly layered.                                                                     |
| [2d_sprite_batch](../examples/2d_sprite_batch.html)                                                 | 保留 | 2d              | Shape 512–8,192 atlas sprites into a spiral galaxy, flowing ribbon, or orbital rings, with live population, speed, and spread controls.                                                                         |
| [2d_text_layout](../examples/2d_text_layout.html)                                                   | 保留 | 2d              | Wrap measured Chinese and Latin text responsively with max lines, ellipsis, letter spacing, and paragraph spacing.                                                                                              |
| [2d_ui_button](../examples/2d_ui_button.html)                                                       | 保留 | 2d              | Resize atlas-backed nine-slice panels and four-state buttons, inspect the source grid and cut lines, and unlock new destinations.                                                                               |
| [geometry_dynamic2](../examples/geometry_dynamic2.html)                                             | 保留 | geometry        | Switch a faceted gem between four shapes by replacing vertex, index and normal buffers on one mesh.                                                                                                             |
| [geometry_dynamic](../examples/geometry_dynamic.html)                                               | 保留 | geometry        | Animate the center vertex of a pleated star and update its normals and vertex buffer in place.                                                                                                                  |
| [geometry_merge](../examples/geometry_merge.html)                                                   | 保留 | geometry        | Build a clockwork flower by merging transformed petals and beads into a single geometry.                                                                                                                        |
| [geometry_primitives](../examples/geometry_primitives.html)                                         | 保留 | geometry        | Build a miniature orrery with a jade cube, orbiting spheres, line rings and distance fog.                                                                                                                       |
| [geometry_custom](../examples/geometry_custom.html)                                                 | 精选 | geometry        | Compare the same faceted fox built with separate or interleaved position and UV buffers. Switch to wireframe to inspect the topology.                                                                           |
| [geometry_color](../examples/geometry_color.html)                                                   | 保留 | geometry        | Interpolate vertex colors across a plane folded into a spectral Möbius ribbon.                                                                                                                                  |
| [geometry_instanced](../examples/geometry_instanced.html)                                           | 精选 | geometry        | Animate a wave of colored spheres with shared geometry and portable instanced batches.                                                                                                                          |
| [wireframe](../examples/wireframe.html)                                                             | 保留 | geometry        | Trace the topology of a skinned glTF model in luminous cyan as it moves.                                                                                                                                        |
| [normal_map](../examples/normal_map.html)                                                           | 精选 | materials       | Adjust a procedural normal map to see a fine engraving come into relief under moving light.                                                                                                                     |
| [shader_material](../examples/shader_material.html)                                                 | 保留 | materials       | Bind portable GLSL to registered std140 uniform blocks and texture samplers, and update reusable buffers each frame.                                                                                            |
| [gltf_material_extensions](../examples/gltf_material_extensions.html)                               | 保留 | materials       | Inspect four curated Khronos glTF assets with anisotropy, clearcoat, iridescence, transmission and thickness-aware volume.                                                                                      |
| [pbr_layered_materials](../examples/pbr_layered_materials.html)                                     | 保留 | materials       | Toggle anisotropy, clearcoat, transmission and volume across a cinematic engine-owned HDR material studio.                                                                                                      |
| [pbr2](../examples/pbr2.html)                                                                       | 保留 | materials       | Read metallic and roughness response across a controlled 30-sample HDR material studio.                                                                                                                         |
| [shaderToy](../examples/shaderToy.html)                                                             | 保留 | materials       | Run an interactive fragment shader with pointer and time inputs.                                                                                                                                                |
| [mat1_soft_matter](../examples/mat1_soft_matter.html)                                               | 精选 | materials       | Explore velvet sheen, backlit amber petals and ivory subsurface wax in a sculptural gallery, with live material comparisons and close-up views.                                                                 |
| [uv_map](../examples/uv_map.html)                                                                   | 保留 | materials       | Trace UV edges from a moving model onto its texture atlas and compare sRGB with linear color.                                                                                                                   |
| [dynamic_global_illumination_atelier](../examples/dynamic_global_illumination_atelier.html)         | 精选 | lighting        | Explore a warm original room by day and lamplight, with DDGI color bounce, an opening door, wall-color changes, and a movable reading lamp.                                                                     |
| [shadow](../examples/shadow.html)                                                                   | 保留 | lighting        | Compare sunlight and twin spotlights in a terracotta courtyard. Adjust the cone edge and watch the shadows move.                                                                                                |
| [pointLight](../examples/pointLight.html)                                                           | 精选 | lighting        | Follow three fireflies around a pearl lotus as their light plays across the rippled pool.                                                                                                                       |
| [cascaded_shadows](../examples/cascaded_shadows.html)                                               | 保留 | lighting        | Explore a rounded plastic toy town with a windmill, lighthouse and miniature train. Compare single-map and four-cascade shadows at the same shadow-texel budget.                                                |
| [clustered_forward_plus_lumen](../examples/clustered_forward_plus_lumen.html)                       | 保留 | lighting        | Illuminate rounded resin sculptures and sixteen gallery fins with up to 192 lights, four sweeping moving heads, three palettes, and GPU clustered shading.                                                      |
| [volumetric_neon_reliquary](../examples/volumetric_neon_reliquary.html)                             | 保留 | lighting        | Enter Khronos Sponza as a neon reliquary where temporal froxels, local fog volumes, clustered spotlights, and depth-aware visibility turn light into architecture.                                              |
| [areaLight](../examples/areaLight.html)                                                             | 精选 | lighting        | Explore how six rectangular lights reflect across the moving blades of a polished metal iris.                                                                                                                   |
| [sphericalHarmonics](../examples/sphericalHarmonics.html)                                           | 保留 | lighting        | Use nine environment irradiance coefficients to light a grid of PBR spheres.                                                                                                                                    |
| [clustered_forward_plus_sponza](../examples/clustered_forward_plus_sponza.html)                     | 保留 | lighting        | Explore Khronos Sponza under 192 animated local lights, GPU Scene culling, clustered shading, HDR bloom, and a cinematic camera tour.                                                                           |
| [stormfront_observatory](../examples/stormfront_observatory.html)                                   | 保留 | lighting        | Unseal a gilded Khronos dragon beneath a Rayleigh–Mie–ozone storm sky with GPU histogram exposure, temporal half-resolution clouds, cloud shadows, aerial perspective, and froxel light shafts.                 |
| [shadow_residency_sanctum](../examples/shadow_residency_sanctum.html)                               | 保留 | lighting        | Enter a procedural moonlit nave where moving GPU Scene casters, fair page circulation, camera-layer isolation, CSM cadence, volumetric shafts, SSR, GTAO, and bloom exercise submission-aware shadow residency. |
| [rain_tea_garden](../examples/rain_tea_garden.html)                                                 | 精选 | lighting        | Visit a Blender-authored anime garden after the rain: warm tea-house light, DDGI color bounce, shadowed mist, fallen-petal decals and layered transparent glass under morning or evening light.                 |
| [compressed_texture](../examples/compressed_texture.html)                                           | 保留 | textures        | Display local KTX textures supported by the active device and report unsupported formats.                                                                                                                       |
| [textureLod](../examples/textureLod.html)                                                           | 保留 | textures        | Set the mip level of a detailed moonlit illustration and inspect the loss of fine detail.                                                                                                                       |
| [canvas_texture](../examples/canvas_texture.html)                                                   | 精选 | textures        | Paint a ringed planet with Canvas and a DataTexture. Compare full uploads with updating only the water.                                                                                                         |
| [video](../examples/video.html)                                                                     | 保留 | textures        | Play a local video on a PBR surface using the shared texture upload path.                                                                                                                                       |
| [animation](../examples/animation.html)                                                             | 保留 | animation       | Blend a meadow rabbit’s walk, run and idle poses. Try Attack to light up the flower.                                                                                                                            |
| [custom_anim_state](../examples/custom_anim_state.html)                                             | 精选 | animation       | Animate a pair of koi with typed animation tracks that step through a procedural texture atlas.                                                                                                                 |
| [live2d](../examples/live2d.html)                                                                   | 保留 | animation       | Animate the official Miku sample with eight motions, pointer follow, physics, and close-up views through the shared WebGL 2 and WebGPU renderer.                                                                |
| [audio_piano](../examples/audio_piano.html)                                                         | 精选 | audio           | Play the supplied Call of Silence piano score with blue bioluminescent plumes, procedural shaders, spatial voices and convolution reverb, or import a local MIDI arrangement.                                   |
| [particle_collision_theatre](../examples/particle_collision_theatre.html)                           | 保留 | particles       | Release a shower of light onto four polished surfaces. Real particle collisions scatter sparks within a quiet architectural frame.                                                                              |
| [particle_elemental_forge](../examples/particle_elemental_forge.html)                               | 保留 | particles       | Molten light rises through a brass instrument: eight emission shapes, fine embers, cold mineral dust, and a calibrated circular plinth.                                                                         |
| [particle_gpu_nebula](../examples/particle_gpu_nebula.html)                                         | 精选 | particles       | A copper accretion disk surrounds a dark core, with glacial dust, WebGPU simulation and resident event routing, plus portable stateless stars.                                                                  |
| [particle_orbital_weave](../examples/particle_orbital_weave.html)                                   | 保留 | particles       | Two comets shed granular wakes while three luminous ribbon and trail systems follow independent inclinations, directions, and periods.                                                                          |
| [particle_noise_fields](../examples/particle_noise_fields.html)                                     | 保留 | particles       | Fine grains and soft mist flow through four mineral currents, with coherent particle velocities, vector and curl noise, and gradual dissolution.                                                                |
| [snow](../examples/snow.html)                                                                       | 精选 | particles       | Watch snow drift over a lantern-lit forest. One instanced billboard geometry carries 10,000 flakes.                                                                                                             |
| [depthTexture](../examples/depthTexture.html)                                                       | 保留 | rendering       | Read a spiral staircase from its depth texture. Color bands reveal the distance from the camera.                                                                                                                |
| [lifegame](../examples/lifegame.html)                                                               | 保留 | rendering       | Paint live cells and evolve them with two alternating render targets.                                                                                                                                           |
| [drawBuffers](../examples/drawBuffers.html)                                                         | 保留 | rendering       | Compare color, normals, position and facing direction written in one pass to four render targets.                                                                                                               |
| [mutracer](../examples/mutracer.html)                                                               | 保留 | rendering       | Orbit textured glTF models in real time, then pause to accumulate path-traced samples and save a PNG.                                                                                                           |
| [renderTarget](../examples/renderTarget.html)                                                       | 保留 | rendering       | Compare the same offscreen scene rendered with one sample and four samples per pixel. Zoom in to see the edges.                                                                                                 |
| [meshlet_strata](../examples/meshlet_strata.html)                                                   | 精选 | rendering       | Explore a Blender-authored sandstone ring garden with layered relief, adaptive meshlet LOD and bounded geometry streaming from distant silhouettes to close surface detail.                                     |
| [stencilTest](../examples/stencilTest.html)                                                         | 精选 | rendering       | Slide between night and sunset inside a portal cut out by the stencil buffer.                                                                                                                                   |
| [tidepost_harbor](../examples/tidepost_harbor.html)                                                 | 精选 | rendering       | Orbit a Blender-built harbor and watch complete HLOD proxies give way to detailed waterfront cells as the camera approaches.                                                                                    |
| [local_reflections_gallery](../examples/local_reflections_gallery.html)                             | 保留 | post-processing | Explore two connected rooms with a cloned glTF model, budgeted HDR reflection captures, parallax correction, probe blending and roughness filtering.                                                            |
| [screen_space_reflections_palace](../examples/screen_space_reflections_palace.html)                 | 精选 | post-processing | Stage the Khronos Car Concept in a seamless smoked-lacquer studio with hierarchical ray tracing, confidence filtering, and temporal reflection resolve.                                                         |
| [bloom](../examples/bloom.html)                                                                     | 保留 | post-processing | Compare engine HDR Bloom against the same raw scene in a WebGPU nocturne driven by 32,768 compute-simulated fireflies around an eclipse shrine.                                                                 |
| [post_process](../examples/post_process.html)                                                       | 保留 | post-processing | Switch convolution kernels over the same rendered scene and compare their output.                                                                                                                               |
| [screen_space_global_illumination_chapel](../examples/screen_space_global_illumination_chapel.html) | 保留 | post-processing | Enter a procedural brutalist chapel where portable stochastic SSGI transports cyan, vermilion, violet, and warm emissive radiance across pale stone.                                                            |
| [scriptable_pipeline](../examples/scriptable_pipeline.html)                                         | 保留 | post-processing | Shape a sculptural gallery with portable highlight extraction, separable bloom, and depth-aware spectral finishing. Compare the result and inspect color, bloom, depth, and contours.                           |
| [temporal_aa_observatory](../examples/temporal_aa_observatory.html)                                 | 保留 | post-processing | Stress fused motion vectors, visibility-aware history, logarithmic depth rejection, and fixed-scale TAAU in a kinetic WebGPU constellation.                                                                     |
| [ground_truth_ambient_occlusion](../examples/ground_truth_ambient_occlusion.html)                   | 保留 | post-processing | Read scales, claws, coils, layered stone contacts, and a deep architectural niche through portable temporal GTAO.                                                                                               |
| [windmere](../examples/windmere.html)                                                               | 精选 | post-processing | Watch gusts sweep the meadow beneath drifting volumetric clouds, focus on the fox or dive below the lake to explore planar reflections, toon lighting and cinematic lenses.                                     |
| [compute_eclipse_shrine](../examples/compute_eclipse_shrine.html)                                   | 保留 | compute         | Orbit a cinematic eclipse built from 65,536 compute-simulated bodies, three indirect spectral layers, PBR relics, HDR bloom, and interactive gravity.                                                           |
| [compute_raytracing](../examples/compute_raytracing.html)                                           | 保留 | compute         | Progressively path trace a refractive Hilo3D crystal wordmark, glass sphere, champagne-metal cube, soft shadows, and cinematic HDR bloom.                                                                       |
| [compute_particles](../examples/compute_particles.html)                                             | 保留 | compute         | Drive 65,536 GPU bodies through aurora, stars, cyber dunes, meteor-wake force fields, boundary collisions, and indirect glow rendering.                                                                         |
| [gaussian_splatting](../examples/gaussian_splatting.html)                                           | 精选 | compute         | Explore a luminous jellyfish in motion, reveal its Gaussian splats, switch to a scanned seashell or open local PLY, SPLAT and SPZ files.                                                                        |
| [compute_gpu_driven](../examples/compute_gpu_driven.html)                                           | 保留 | compute         | See Forward+, Gaussian splats, and a curl-noise Hilo3D GPU particle wordmark stay on the public Render Graph.                                                                                                   |
| [cameraHelper](../examples/cameraHelper.html)                                                       | 保留 | interaction     | Look through a second camera as its frustum sweeps across a ring of markers. Compare the inset with the orbit view.                                                                                             |
| [raycast](../examples/raycast.html)                                                                 | 精选 | interaction     | Hover over a crystal butterfly to trace the hit point. Tap a wing to reveal the depth order of its facets.                                                                                                      |
| [mesh_picker](../examples/mesh_picker.html)                                                         | 精选 | interaction     | Click a robot part to select it with MeshPicker. Shift-click to add or remove parts.                                                                                                                            |
| [webxr](../examples/webxr.html)                                                                     | 保留 | interaction     | Enter an immersive WebXR session on a supported device using WebGL 2.                                                                                                                                           |
| [loader/glTF_loader](../examples/loader/glTF_loader.html)                                           | 保留 | loaders         | Track loading progress and compare embedded cameras, transparency and punctual lights across glTF models.                                                                                                       |
| [glTFViewer/index](../examples/glTFViewer/index.html)                                               | 保留 | loaders         | Load glTF 2.0 models from a URL, files, or a dropped folder.                                                                                                                                                    |
| [loader/shader/shader_loader](../examples/loader/shader/shader_loader.html)                         | 保留 | loaders         | Load an external vertex and fragment shader to animate a rippling ribbon of light.                                                                                                                              |
| [asset_streaming](../examples/asset_streaming.html)                                                 | 保留 | loaders         | Stream KTX2/Basis textures with coarse-first detail, worker decoding, bounded residency and hidden-set eviction.                                                                                                |
| [physics/rapier_character](../examples/physics/rapier_character.html)                               | 精选 | physics         | Guide a porcelain courier through a miniature obstacle course using collision-constrained character motion, stair assistance, jumping and visible scene queries.                                                |
| [physics/rapier3d](../examples/physics/rapier3d.html)                                               | 保留 | physics         | Start a 29-domino chain reaction, launch a CCD projectile into a stacked tower, and apply impulses to compound bodies in a porcelain-and-brass physics garden.                                                  |
| [physics/rapier_joints](../examples/physics/rapier_joints.html)                                     | 保留 | physics         | Drive a machined flywheel, connecting rod and prismatic slider, then disturb a spring-coupled double pendulum to trace motion through a complete mechanism.                                                     |
| [physics/rapier2d_marble](../examples/physics/rapier2d_marble.html)                                 | 保留 | physics         | Guide 30 marbles through motorized splitters, collision pins and five sensor scoring lanes in a layered mechanical cabinet with automatic recirculation.                                                        |
| [physics/rapier_materials](../examples/physics/rapier_materials.html)                               | 保留 | physics         | Release four matched samples in calibrated bounce instruments and compare four independent friction ramps with live rebound and travel measurements.                                                            |
| [physics/rapier_bridge](../examples/physics/rapier_bridge.html)                                     | 保留 | physics         | Load a miniature suspension bridge and watch segmented decking, dynamic cable links and spring hangers distribute weight through real constraints.                                                              |
| [gtao_acceptance_lab](../examples/gtao_acceptance_lab.html)                                         | 保留 | advanced        | Validate contact scale, thin geometry, depth edges, normal detail, material response, and temporal rejection in a deterministic dual-backend GTAO fixture.                                                      |

<!-- /catalog -->

## 验证边界

目录清单检查确认页面与源文件存在、元数据完整、类别与后端一致、无重复标题、保留浏览器缩放。画廊浏览器测试验证筛选与 URL 状态、实际 iframe 导航、历史恢复、手机焦点和错误重试。渲染验证继续使用原有双后端原生 draw、submit、像素与错误门禁；清单审阅不等于所有美术场景都做过人工逐帧验收。

## Adjacent 局部反射

[local_reflections_gallery](../examples/local_reflections_gallery.html)
使用两个相邻展厅演示局部反射、跨房间材质混合、离屏光源、动态捕获和粗糙度过滤。双后端共享实现；展示资产由代码生成，无外部下载。使用 OrbitControls 和共享稳定截图协议，支持资源销毁与 persisted 页面恢复。

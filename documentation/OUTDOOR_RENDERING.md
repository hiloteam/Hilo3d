# 风栖湖与户外渲染

当前源码新增的可选能力，适用于 WebGL2 和 WebGPU 的 HDR
Forward 管线。已发布包的能力请按[版本说明](./VERSIONS.md)核对。

运行 `npm run examples:dev`，打开
[Windmere / 风栖湖](../examples/windmere.html)。在湖畔观察风车与镜像叶片、移动帆船和岸线，在小狐镜头改变对焦距离，再到水下观察鱼群、衰减和焦散。拖拽与滚轮使用
`OrbitControls`。切到「草坡」后，在「画面」中把风速从 0 调到 2 倍，观察亮色波峰沿坡面推过、草尖弯曲和云团漂移。可以单独关闭水面、植被、云层、Toon 和镜头。暂停按钮冻结场景动画，渲染和时域收敛继续运行。

[管线与镜头设置](../examples/windmere.ts) · [几何、植被与动画](../examples/scenes/windmere.ts) ·
[双后端测试](../test/spec/renderer/OutdoorRendering.test.ts)

## 场景美术

草浪、树木、云和风车共用一个随风速累积的时钟，调速时保持相位连续。主视图和湖面倒影共用同一片天空。

- [草坡](../examples/scenes/windmere-meadow.ts)按地形坡度、水位和步道位置分布草簇，近景叠加较短的底层草。每片叶子的根部单独贴合地面，叶尖的弯曲和高光随同一阵风移动。深度、颜色和运动向量通道使用相同的顶点变形。
- [体积云](../examples/scenes/windmere-sky.ts)在场景初始化时生成 144 × 48 ×
  144 的三维纹理，记录云形、透光率和两路噪声。片元着色器沿视线最多采样 26 步，遇到浓密云层会提前结束。远处山脊取自内置 ImageGen 绘制的[全景图](../examples/assets/windmere/alpine-sky.webp)下沿，[生成提示词](./images/windmere/prompts.md)随图保存。
- [小狐](../examples/scenes/windmere-fox.ts)用连续曲面和顶点色表现面颊、毛尖、耳内渐变，眨眼、转头和尾巴各有独立节奏。
- [风车与村落](../examples/scenes/windmere-village.ts)包括环形阳台、拱窗、分层屋顶和弧面布帆。[花园和码头](../examples/scenes/windmere-garden.ts)的花木与石路沿地形布置。
- [湖面和浅滩](../examples/scenes/windmere-lake.ts)包含帆船、睡莲、游鱼和水草。潜入水下时才绘制水面下侧和透明光束。开启时域抗锯齿后，水体沿用稳定相机快照的透视投影，再合成光束。

## 实机截图

以下五个视角来自 Chromium 在 Apple M3 Max 上运行的 WebGPU 独立构建，使用正式画质设置和 1440 ×
900 画布。

![草坡视角下的草浪、野花和风车背后的体积云](./images/windmere/meadow.png)

| 湖畔 · 岸线泡沫和水面倒影                                                 | 小狐 · 卡通光照和背景虚化                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![湖面映出风车，码头旁停着帆船](./images/windmere/lake.png)               | ![小狐在焦平面内，后方村落和林地虚化](./images/windmere/fox.png)          |
| **风车 · 地形层次和风动植被**                                             | **水下 · 光线衰减和湖底焦散**                                             |
| ![风车背后是分层山脊和松林，坡上长着草和野花](./images/windmere/mill.png) | ![锦鲤游过光束和湖底焦散，周围可见水草与气泡](./images/windmere/dive.png) |

## 水面和镜头

以下配置适用于使用透视相机、无对数深度、单采样的场景。两种投影深度方向都可用。离屏输出应使用
`depthStencilAttachment: false`，由 Forward 创建可采样的中间深度。

```ts
import { CinematicLens, PostProcessRenderPipelineFactory, WaterSurface } from 'hilo3d';

const water = new WaterSurface({ level: 0, reflectionSize: 512, amplitude: 0.055 });
const lens = new CinematicLens({
    focusDistance: 12,
    focusRange: 4,
    aperture: 2,
    shutter: 0.4,
    volumes: [
        {
            min: [-3, 0, 2],
            max: [3, 5, 8],
            fade: 1,
            settings: { focusDistance: 3, aperture: 6, exposure: 0.15 }
        }
    ]
});
const renderPipeline = new PostProcessRenderPipelineFactory({
    water,
    lens,
    temporalAA: {},
    opaqueTexture: false
});
```

把 `renderPipeline` 传给 Stage 或 Renderer，逐帧设置
`water.time`，单位为秒。应用可以共用配置，每个 renderer 单独拥有镜像目标、相机和参数池。切换镜头时调用相机的
`invalidateTransformHistory()`。镜头和水面会跳过正交相机。当前接口适用于 Forward 系列，Clustered 工厂尚未接入这两个功能。

### 水体

- 一个水平面可以用 `region`
  限定中心 XZ 和两个半长。水上从场景深度重建不透明命中点，解析求交并沿视线修正波高。三组波生成法线，深度差控制泡沫，吸收、折射、焦散、高光和菲涅耳反射均在线性空间计算。折射偏移遇到前景会回退到原像素。水下使用浸没路径长度、临界角过渡和程序化光纹。这些近似适合湖面，暂不处理破碎浪、船体流体耦合或多层折射。
- 水上主视图裁剪前录制一次带斜近平面的镜像辅助视图。它只捕获不透明和遮罩队列，复用场景灯光与阴影，排除水面自身和透明队列。使用
  `reflectionLayers`
  过滤高成本小物件。含扩散 SSS 的物体要移至镜像排除层或提供替代物。水下跳过镜像绘制。
- `reflectionSize`
  为零时不创建镜像目标，使用天空色近似。启用时分辨率上限为 2048，镜像的 RGBA16F 与 Depth32F 合计每像素 12 字节。768 方形目标占 6.75
  MiB，另计主视图合成、阴影和在途资源。运行时关闭 `enabled` 跳过绘制并保留已分配的镜像目标。
- 水面在不透明时域重建和必要的稳定深度重绘后生成新的 HDR 颜色与深度，随后进行折射快照和透明绘制。写出的深度包括水面，不透明场景的原始模板内容不会复制到新附件。需要跨水面保存模板遮罩时请把遮罩绘制安排在合成之后。

### 景深、运动模糊与区域参数

- 镜头在透明合成后、Bloom 前进行一次全屏处理。模糊共用一次 8、12 或 20 点采样，按深度拒绝前景串色。清晰且低速像素直接跳过采样循环。最大散焦半径为 20 像素，快门轨迹上限为 32 像素。运动使用已有的
  `motionDepth`，否则按需补录不透明 motion-vector 通道。只有快门非零时才需要运动数据。自定义不透明材质须为此提供运动通道。水和半透明物体不生成独立运动矢量。
- `volumes` 采用世界空间轴对齐包围盒。由外缘向内平滑增加权重，按数组顺序逐项覆盖声明的属性。可用
  `lens.evaluate(x, y, z)` 检查合成结果。实时对焦优先于区域值，把 `lens.focusDistance` 设为 `null`
  可恢复自动混合。
- `createColorLUT(size, rgb)`
  接受 2 至 64 阶 RGB 立方体，红色变化最快。上传为 RGBA8 二维图集，片元内对相邻蓝色切片做线性插值，形成三线性查找。输入域是 0–1 的线性 RGB，超过 1 的 HDR 余量保留给 Bloom 和显示映射。纹理由调用方负责销毁。可选效果还包括深度边缘描线、远景雾、镜头鬼影、色差及颗粒。

## 地形、植被与风格化材质

- `HeightfieldTerrain`
  复制正方形高度图，沿 XZ 平面居中。每行从负 X 到正 X，行号沿正 Z 增加。各块共享全图边界法线与归一化绘制权重。`heightAt`
  使用最高精度网格的三角形插值，适用于放置物体。它不随显示 LOD 改变。
- `layers`
  可按高度、斜率和局部坐标混合线性颜色。需要贴图时将三层颜色分别设为红、绿、蓝单位向量，将对应的 2D 贴图传入
  `BasicMaterial.terrainMaps`。此模式借用 diffuse、ambient 和 emission 三个槽，使用每槽的 UV、变换和编码。材质需要光照和 RGB 顶点权重。
- 把 `terrain.root` 加入场景。调用 `terrain.updateLOD(eye)`
  时传入地形局部相机位置。切换距离从相机到块的 XZ 边界计算，双向各留 5% 迟滞。网格按二倍步长降采样，边缘裙边覆盖相邻细节差异。所有等级在构建时生成，首次绘制一个新等级可能触发上传。高度图单边最多 2048 个单元，每边最多 64 块。
- `terrain.scatter`
  在给定种子和密度函数下生成可重复的静态分布。同一块的植株合并成一个索引网格，支持远处四选一稀疏化和距离裁剪。每次调用限制为一百万个候选、四百万个源顶点和两千四百万个源索引。原型使用紧密排列的 float3 位置和法线，可选 float2
  UV0 和 float3/4 颜色。适合静态草木，单株独立变换、蒙皮和流式装载请用其他路径。
- 打开 `BasicMaterial.wind`
  后，RGBA 顶点色的 alpha 表示弯曲权重。缺少第四通道的植被原型在合批时从高度生成权重。用
  `material.setWindTime(seconds, previousSeconds)`
  提供本帧与上一成功提交帧时间。风场共用主绘制、深度、阴影和运动顶点逻辑。相机裁剪和阴影投影包含风动余量。风动阴影会持续失效，细草默认不投影。
- `BasicMaterial.toon`
  为 2 至 8 档光照提供过渡、暗面色、轮廓光和分段高光。可选 MatCap 使用 Phong 族空闲高光槽，视空间法线选取捕获贴图。需要独立屏幕轮廓时设置镜头的
  `outline` 与 `ink`。

## 验证与测量

- 运行
  `npm run test:unit -- test/spec/renderer/OutdoorRendering.test.ts`，覆盖两种后端的非对称倒影和颜色查找、正反深度、失败重试、资源释放、WebGPU 设备恢复、地形采样、植被与区域混合。
- [浏览器用例](../test/ui/post-processing.spec.ts) 使用 `?test=1`
  保留真实场景和提交等待并缩小附件，在像素比较后继续检查交互、改尺寸、页面恢复与销毁。加
  `&quality=production` 可保留正常分辨率预算。
- 在无 `test` 的页面添加 `?backend=webgpu&measure=1` 或
  `?backend=webgl2&measure=1`。静置在湖畔，60 帧预热后采集 120 帧。控制台与
  `document.body.dataset.measurement`
  提供 P50/P95 帧起点间隔和从 Stage 更新回调到同步提交返回的 CPU 时间，以及最后一帧公开绘制计数。它们不包含提交后的 GPU 完成等待，不能推导屏幕实际显示时间。使用独立的[性能协议](./ENGINEERING.md#srp-performance-diagnostics)进行跨提交比较。

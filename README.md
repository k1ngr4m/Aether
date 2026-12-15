<div align="center">

<br />

<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="64" height="64" rx="18" fill="#071224"/>
  <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.5"/>
  <circle cx="32" cy="32" r="20" stroke="#38BDF8" stroke-width="2" stroke-opacity="0.85"/>
  <ellipse cx="32" cy="32" rx="20" ry="7.8" stroke="#7DD3FC" stroke-width="1.6" transform="rotate(-24 32 32)"/>
  <circle cx="32" cy="32" r="4.5" fill="#E0F2FE"/>
</svg>

# AETHER · 苍穹气象观测站

**全维度大气数据可视化 · 实时 3D 苍穹渲染 · 多图层气象雷达与精准经纬度观测平台**

<p>
  <img src="https://img.shields.io/badge/React-19-38bdf8?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-WebGL_3D-0ea5e9?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/MapLibre_GL-v5_Globe-2563eb?style=flat-square&logo=maplibre&logoColor=white" alt="MapLibre GL" />
  <img src="https://img.shields.io/badge/ECharts-5.6-f59e0b?style=flat-square&logo=apacheecharts&logoColor=white" alt="ECharts" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/API_Key-Zero_Key_Ready-10b981?style=flat-square" alt="Zero API Key" />
</p>

<p>
  基于 <strong>Open-Meteo 全系公开气象接口</strong> 构建，无需申请任何 API Key 即可开箱即用。<br />
  单坐标覆盖 <strong>140+ 项实时气象、高空探空、空气花粉、海洋波浪、水文径流与多模式数值集合指标</strong>。
</p>

<br />

<img src="./docs/screenshots/hero-observatory.png" alt="Aether Hero Observatory" width="100%" />

</div>

---

## 视觉与功能预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/weather-map-isobars.png" alt="多图层气象地图与海平面等压线" />
      <br />
      <sub><strong>多图层气象地图</strong> · 实时 2 hPa 等压线追踪、高低压中心、风场流线与雷达回波</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/globe-3d-terminator.png" alt="3D 晨昏线气象地球仪" />
      <br />
      <sub><strong>3D 晨昏线气象地球仪</strong> · 实时太阳晨昏线、大气 Fresnel 散射光环与球面点击取点</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/screenshots/marine-waves-rain.png" alt="三亚海域波浪潮汐与 3D 降雨背景" />
      <br />
      <sub><strong>海域精准坐标观测（18.1850°N, 109.6420°E）</strong> · 实时风浪/涌浪分解、洋流、天文潮位曲线与 3D 实时雨丝渲染</sub>
    </td>
  </tr>
</table>

---

## 核心特性

### 1. 全球精准定位与经纬度直达
- **中英文全球检索**：基于 Open-Meteo Geocoding API，支持全球任意城市、行政区与地标模糊搜索。
- **经纬度直输解析**：在搜索框直接输入 `39.9042, 116.4074` 或 `18.185°N, 109.642°E` 即可瞬间定位至小数点后四位坐标。
- **地图 / 3D 地球仪任意点选**：点击任意陆地或海面坐标，自动触发 Photon 逆地理编码 + 高程查询并刷新全站气象数据。
- **GPS 一键定位与 URL 同步**：自动同步 `?lat=&lon=&name=` 查询参数，支持收藏常驻观测站与分享精确坐标。

### 2. 双引擎实时 3D 视觉系统（Three.js WebGL）
- **实时 3D 苍穹天气引擎**（`WeatherSky3D`）：
  - 自定义 GLSL Rayleigh / Mie 大气散射天空穹顶与太阳光晕；
  - 随实时云量与风速动态演变的 3D 体积分层云、受风向偏斜的 3D 雨丝、湍流 3D 飘雪、三维雷暴闪电与夜空繁星；
  - 支持「跟随实况」与 8 种大气场景实时预览（晴空、暮光、厚云、降雨、雷暴、降雪、浓雾、星夜）。
- **可交互 3D 晨昏线地球仪**（`AtmosphericGlobe3D`）：
  - 依据当前 UTC 时间与太阳赤纬实时渲染全球昼夜晨昏线与夜侧城市群辉光；
  - 锚点上空垂直悬浮 `1000 / 850 / 500 / 200 hPa` 高空等压面探空环与全球急流轨线；
  - 支持鼠标拖拽惯性旋转、滚轮缩放与球面射线精确取点。

### 3. 多图层交互式气象地图（MapLibre GL v5 + Canvas 气象场）
- **底图与投影切换**：支持 `2D 墨卡托` / `3D 球体投影`，以及 `暗夜矢量 (OpenFreeMap)`、`高清卫星 (Esri World Imagery)`、`中文街道 (高德瓦片)` 三套底图。
- **9 大零 Key 实时气象图层**：
  | 图层 | 数据来源与渲染算法 |
  |---|---|
  | **风场流线** | Open-Meteo 实时空间格点 U/V 矢量场 + 780+ 粒子流线动态渲染（Windy 风格） |
  | **雷达降水** | RainViewer 全球多普勒雷达实时瓦片 + 播放/暂停/时间轴拖拽动画 |
  | **海平面气压 & 等压线** | 双线性气压热力场 + Marching-Squares 2 hPa 等压线追踪 + 自动 `H` / `L` 中心标注 |
  | **2m 气温热力场** | 格点双线性温度场渲染 + 区域站点实时温度标牌 |
  | **降水强度 / 总云量 / 相对湿度** | Open-Meteo 实时批量空间格点插值热力场 |
  | **空气质量 US AQI / 紫外线 UV** | Open-Meteo Air Quality & UV 实时空间分布场 |

### 4. 全谱系 Open-Meteo 气象维度覆盖（单点 140+ 实时变量）

| 观测模块 | Open-Meteo 接口 | 覆盖的核心气象变量 |
|---|---|---|
| **实况穹顶 & 15 分钟临近预报** | `Forecast (current + minutely_15)` | 2m 气温、体感、WMO 代码、未来 6h 逐 15 分钟温降与闪电潜势、太阳轨迹与有效日照、风向罗盘/阵风/蒲福风级、海平面与本站气压及 3h 趋势、露点/湿球/VPD、低中高分层云量、能见度 |
| **逐小时（48h/72h/7d）& 16 日趋势** | `Forecast (hourly + daily)` | 2m/80m/120m/180m 垂直温层与风切变、雨/阵雨/降雪/积雪深度、CAPE/CIN/抬升指数/0°C 冻结层/边界层高度/整层水汽、16 日温谱条与每日明细展开 |
| **高空等压面探空** | `Forecast (Pressure Levels)` | `1000 / 925 / 850 / 700 / 500 / 300 / 200 hPa` 位势高度、温度、相对湿度、云量、高空急流风向与风速（支持实况/+12h/+24h/+48h 切换） |
| **五大全球数值模式比对** | `Forecast (Multi-Model NWP)` | 同步对比 **ECMWF IFS · NOAA GFS · DWD ICON · JMA GSM · CMC GEM** 的气温、降水、风速与气压预报，自动计算模式共识度评分 |
| **空气质量与过敏花粉** | `Air Quality API` | US AQI、EU AQI、PM2.5、PM10、O₃、NO₂、SO₂、CO、CO₂、沙尘、气溶胶光学厚度 AOD、NH₃、CH₄ 以及 6 种植物花粉浓度 |
| **太阳辐射、光伏与蒸散** | `Forecast (Solar & ET)` | 短波总辐射 GHI、直接辐射、天空散射、法向直射 DNI、倾角辐射 GTI、地表长波、晴空 vs 实况 UV、FAO 参考蒸散 ET₀ |
| **土壤热湿垂直剖面** | `Forecast (Soil Profile)` | 地下 `0 / 6 / 18 / 54 cm` 四层土壤温度与 `0–1 / 1–3 / 3–9 / 9–27 / 27–81 cm` 五层体积含水量 |
| **海洋波浪、洋流与潮汐** | `Marine API` | 有效波高、风浪、主/次涌浪高度与周期、海表温度 SST、洋流流速与流向、含天文潮汐海面高程 MSL（内陆坐标自动提供代表性海区一键跳转） |
| **水文与河流洪水径流** | `GloFAS Flood API` | 过去 7 天 + 未来 30 天河流径流量（实测/集合均值/中位数/P25–P75 置信带/极值上限 `m³/s`） |
| **去年同期历史气候对比** | `ERA5 Archive API` | 将未来 14 天预报与去年同日历史真实归档记录叠图比对，自动计算偏暖/偏冷距平 |
| **全量原始指标矩阵** | 全接口聚合 | 检索查看当前坐标全部 140+ 项原始参数键、实时读数与单位，支持一键导出完整 JSON |

---

## 系统架构

```mermaid
flowchart LR
  UI["Aether UI (React 19 + Tailwind v4 + Motion)"]
  SKY["Three.js 3D Sky & Globe"]
  MAP["MapLibre GL v5 + Canvas Field & Wind Particles"]
  CHART["ECharts 5.6 Scientific Charts"]
  ENGINE["Open-Meteo Data Engine (src/services/openMeteo.ts)"]

  UI --> SKY
  UI --> MAP
  UI --> CHART
  UI --> ENGINE

  ENGINE --> OM1["Open-Meteo Forecast / Minutely-15 / Pressure Levels / Multi-Model"]
  ENGINE --> OM2["Open-Meteo Air Quality / Marine / Flood / Archive / Geocoding"]
  MAP --> RV["RainViewer Live Radar"]
  MAP --> TILE["OpenFreeMap Dark / Esri Satellite / Amap"]
```

---

## 快速开始

### 环境要求
- Node.js `>= 20`
- 推荐使用 `pnpm`（或 `npm`）

### 安装与运行

```bash
# 克隆项目
git clone https://github.com/k1ngr4m/Aether.git
cd Aether

# 安装依赖
pnpm install

# 启动本地开发服务器 (默认 http://localhost:5173)
pnpm dev

# TypeScript 类型检查与生产构建
pnpm build

# 预览生产构建产物
pnpm preview
```

---

## 零 Key 运行与可选三方 API Key 扩展

**本项目默认 100% 免费零 Key 运行**，开箱即可使用全部气象数据、多图层雷达与 3D 引擎。  
如果你希望进一步扩展商业级全球气象瓦片或国内官方预警，可点击页面右上角「**扩展 API**」填入以下可选 Key（所有 Key 仅保存在你的浏览器 `localStorage`，绝不上传服务器）：

| 服务商 | 解锁扩展能力 | 免费申请入口 |
|---|---|---|
| **OpenWeatherMap (OWM)** | 在地图台立即激活 OWM 原生全球降水、云图与温度瓦片图层 | [注册并获取 My API Keys](https://home.openweathermap.org/users/sign_up) |
| **Mapbox** | 预留扩展 3D DEM 地形与高清混合卫星底图 | [注册并获取 Public Token](https://account.mapbox.com/auth/signup/) |
| **和风天气 QWeather** | 预留扩展中国气象局官方灾害预警与生活指数 | [控制台免费订阅](https://console.qweather.com/) |
| **WAQI** | 预留扩展全球 30,000+ 实体地面环保监测站实测 AQI | [免费申请 Token](https://aqicn.org/data-platform/token/) |

---

## 目录结构

```text
src/
├── components/
│   ├── common/          # Phosphor 气象图标与自适应 ECharts 容器
│   ├── map/             # MapLibre 多图层地图台、双线性热力场、等压线与风场粒子引擎
│   ├── modals/          # 三方 API Key 扩展抽屉 & 全量原始 API 指标矩阵弹窗
│   ├── nav/             # 顶部悬浮控制岛（全球检索、经纬度解析、GPS、单位切换）
│   ├── sections/        # 实况穹顶、时序与16日预报、高空探空与多模式、环境水文六维面板
│   └── three/           # Three.js 实时 3D 天空引擎 & 3D 晨昏线气象地球仪
├── services/
│   └── openMeteo.ts     # Open-Meteo 全系接口并发引擎、空间格点批量采样与逆地理编码
├── types/
│   └── weather.ts       # 完整 TypeScript 气象类型定义
└── utils/
    └── weatherMeta.ts   # WMO 气象码表、蒲福风级、AQI/UV/CAPE 评估、经纬度解析与单位换算
```

---

## 数据与开源致谢

- 气象、空气质量、海洋、洪水、历史归档与地理编码数据：[Open-Meteo](https://open-meteo.com/)（CC BY 4.0）
- 全球实时降水雷达瓦片：[RainViewer](https://www.rainviewer.com/)
- 暗夜矢量地图与卫星影像：[OpenFreeMap](https://openfreemap.org/) / Esri World Imagery
- 逆地理编码：[Photon (Komoot)](https://photon.komoot.io/)

## License

[MIT](./LICENSE)

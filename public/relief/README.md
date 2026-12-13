# 十一山地表切片

仅作河岸地形浏览。山名标注取景位置，无法据此确定行政、景区或生态边界。公开地表高程包含植被与建筑物。示例点无定位依据，不作为设施证据。

## 来源

- [Copernicus DEM GLO-30 Public 2021](https://registry.opendata.aws/copernicus-dem/)，2026-12-13 访问。按 [Copernicus 使用条款](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) 裁切、重采样、量化。produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- 水域单独提供为 .water 文件。© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。来自 2026-10-20 已归档的 [湘江关系 8727387](https://www.openstreetmap.org/relation/8727387) 及其内环。水域掩膜按 ODbL 1.0 提供，不代表实时水位。

## 取景与数据复现

下表为 WGS84 网格中心坐标。取景中心朝河面偏移，山名与河面可在同一画面内阅读。鹅羊山按公开报道中的道路范围与地表起伏概略定位，昭山按公开的昭山寺位置及其周边取景。

|文件名|参考范围|中心经度|中心纬度|边长 m|高程分幅|
|---|---|---:|---:|---:|---|
|yuelu|岳麓山，项目地点目录|112.93486338|28.1892|6320|N28 E112|
|eyang|[鹅羊山公园](https://hunan.voc.com.cn/news/202006/24634237.html)|112.94697181|28.3050|3480|N28 E112|
|dawang|[大王山林地](https://mapcarta.com/zh/W656409816)|112.91188647|28.0748|5600|N28 E112|
|zhao|[昭山寺](https://en.wikipedia.org/wiki/Zhaoshan_Temple)|112.99884956|27.9676|3980|N27 E112、N27 E113|
|shutang|[书堂山](https://www.icswb.com/h/100040/20220419/758446.html)，地名与高程交叉定位|112.86972229|28.4011|3150|N28 E112|
|matan|[麻潭山](https://dz.rednet.cn/content/646842/59/14182775.html)，公开地名点，范围待核|112.87208484|28.38056|3540|N28 E112|
|gu|[谷山](https://www.icswb.com/h/100040/20250919/946048.html)，森林公园附近高地|112.90739125|28.26194|8200|N28 E112|
|xiufeng|[秀峰山](https://www.amap.com/place/B02DB0TQZC)，公园片区近似定位|112.96847925|28.2941|3100|N28 E112|
|fenghuang|[凤凰山](https://news.hnu.edu.cn/info/1023/15506.htm)，开放地图地物参考点|112.94559972|28.1843326|2100|N28 E112|
|tianma|[天马山](https://www.xjjt.com.cn/xjyy/content/17978520)，开放地图地物参考点|112.94674008|28.1771833|2350|N28 E112|
|shifeng|[狮峰山](https://mapcarta.com/W656374045)，森林公园林地参考点|112.90302320|28.0899|3950|N28 E112|

书堂山局部取景不含湘江主河道，水域掩膜为空。新增七个取景点来自湘江沿岸十一山研究地图，地名和资料仅作为片区参考。

两类网格均为 217 × 217，逐行由北向南，每行从西向东，边界含两端。经纬度按中心纬度的局部近似计算，纬度每度 111320 米，经度每度再乘中心纬度余弦。高程按原始 1 角秒网格的像元中心双线性采样，.dem 为小端有符号 16 位分米，保留低于零的值。水域按 4 倍分辨率栅格化后做面积平均，.water 为 8 位覆盖率，255 为全水域。网页渲染会做邻域平滑、垂直放大、岸线处理和边缘淡化，源切片独立保留。更密的显示网格不会提高原数据精度。

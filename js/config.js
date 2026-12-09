/* ==========================================================
   配置：照片数量 / 路径 / 分幕时长
   修改这里即可调整照片规模与节奏，无需动逻辑代码。
   ========================================================== */
(function () {
  'use strict';
  window.XMAS = window.XMAS || {};

  window.XMAS.CONFIG = {
    // 相框数量：6 / 12 / 18 均可
    photoCount: 12,
    // 约定命名：photos/01.jpg … photos/12.jpg
    photoPath: 'photos/',
    photoExt: 'jpg',
    // 也可直接给数组覆盖上面的约定，例如：
    // photos: ['photos/01.jpg', 'photos/family.png', 'photos/trip.jpg'],
    photos: null,

    // 标题逐字延迟（秒）
    titleStep: 0.036,
    // 树体描线的绝对基准（原时间轴里树从 2.0s 开始）
    treeBase: 2.0,
    // 圆框依次入场的间隔（秒）
    frameStep: 0.17,

    // 四幕：auto 为自动停留毫秒数，0 表示停住
    acts: [
      { id: 'intro',  label: '序', auto: 2400 },
      { id: 'tree',   label: '树', auto: 4600 },
      { id: 'frames', label: '影', auto: 4800 },
      { id: 'wish',   label: '愿', auto: 0 }
    ]
  };
})();

/**
 * 全站文案：严格对齐参考小程序
 * 后续如需改文案，只改这里
 */
export const COPY = {
  brand: 'ST Alive 普拉提工作室',
  slogan: '把身体，交还给呼吸',
  sloganSub: 'PILATES STUDIO',
  addresses: [
    '四明别墅教室：愚园路576弄47号1楼前门',
    '愚园坊教室：愚园路483弄14号101后门',
  ],
  venueAddress: '上海市静安区愚园路576弄',
  venuePhone: '15601910296',

  venueInfoTitle: '场馆信息',
  teacherTitle: '教练团队',
  envTitle: '场馆环境',
  activityTitle: '近期活动',

  tabHome: '场馆首页',
  tabSchedule: '课程预约',
  tabMine: '个人中心',

  courseTabs: ['课程', '私教', '场地'],
  filters: ['全部课程', '全部教练', '全部时段'],

  teacherIntro: '教练简介',
  teacherCourses: '所授私教',
  favorite: '收藏',

  mine: {
    totalDays: '累计天数',
    totalTimes: '累计训练次数/次',
    monthTitle: '本月',
    monthAll: '全部',
    monthTimes: '训练次数',
    monthDays: '训练天数',
    monthDuration: '训练时长/分钟',
    centerTitle: '个人中心',
    serviceTitle: '场馆服务',
    grid: [
      { icon: 'card', text: '我的会员卡' },
      { icon: 'record', text: '我的预约记录' },
      { icon: 'checkin', text: '我的签到记录' },
      { icon: 'order', text: '我的订单' },
      { icon: 'activity', text: '活动报名记录' },
      { icon: 'advice', text: '我的训练建议' },
      { icon: 'coupon', text: '我的代金券' },
      { icon: 'note', text: '我的个人记录' },
      { icon: 'bell', text: '消息提醒管理' },
      { icon: 'heart', text: '我的收藏' },
      { icon: 'group', text: '我的拼团' },
      { icon: 'calendar', text: '训练日历' },
    ],
    service: [
      { icon: 'shop', text: '门店信息' },
      { icon: 'coin', text: '课时充值' },
      { icon: 'hourglass', text: '课时明细' },
      { icon: 'clock', text: '营业时间' },
    ],
  },
};

/** 课程状态 -> 展示文案（对齐参考图） */
export const COURSE_STATUS_TEXT: Record<string, string> = {
  available: '可预约',
  few: '可预约',
  full: '已满',
  stopped: '已停止预约',
  started: '进行中',
  ended: '结束',
  cancelled: '已取消',
  booked: '已预约',
};

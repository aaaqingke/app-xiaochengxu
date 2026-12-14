import { call } from '../../utils/request';
import { ensureLogin } from '../../utils/auth';
import { buildDateStrip, dateLabel, monthLabel } from '../../utils/format';
import { COPY } from '../../utils/copy';

const TYPE_IDS = ['', 'private', 'space'];
const TYPE_OPTIONS = [
  { key: '', label: '全部课程' },
  { key: 'group', label: '团课' },
  { key: 'private', label: '私教' },
  { key: 'space', label: '场地' },
];
const PERIOD_OPTIONS = [
  { key: 'all', label: '全部时段' },
  { key: 'am', label: '上午' },
  { key: 'pm', label: '下午' },
  { key: 'night', label: '晚上' },
];

function labelOf(list: any[], key: string, fallback: string) {
  const hit = list.find((i) => i.key === key);
  return hit ? hit.label : fallback;
}

Page({
  data: {
    typeTabs: COPY.courseTabs,
    activeType: 0,
    typeOptions: TYPE_OPTIONS,
    periodOptions: PERIOD_OPTIONS,
    teachers: [{ id: '', name: '全部教练' }] as any[],

    typeId: 'group',
    teacherId: '',
    room: '',
    period: 'all',
    onlyAvailable: false,

    filterTypeLabel: '团课',
    filterTeacherLabel: '全部教练',
    filterPeriodLabel: '全部时段',
    filterActive: false,
    filterSummary: '全部教室 · 全部教练 · 全部时段',

    dates: [] as any[],
    activeDate: '',
    dateLabel: '',
    monthLabel: '',
    courses: [] as any[],
    loading: true,

    filterVisible: false,
    draft: { typeId: 'group', room: '', teacherId: '', period: 'all', onlyAvailable: false },

    sheetVisible: false,
    detail: null as any,
    booking: false,
    remindTpl: '',
    loadError: '',
    dateItemW: 0,
    groups: [] as any[],
    spaceRooms: ['四明别墅教室', '愚园坊教室'],
    spaceRoom: '四明别墅教室',
    slots: [] as any[],
    selHours: [] as number[],
    selText: '' as any,
    expandedId: '',
  },

  onLoad() {
    const dates = buildDateStrip(14, 0);
    const today = dates[0].date;
    this.setData({
      dates,
      activeDate: today,
      dateLabel: dateLabel(today),
      monthLabel: monthLabel(today),
      draft: {
        typeId: this.data.typeId,
        room: this.data.room,
        teacherId: '',
        period: 'all',
        onlyAvailable: false,
      },
    });
    ensureLogin().catch(() => {});
    this.loadTeachers();
    this.loadCourses();
    this.loadCalendar();
  },

  onHide() {
    this.setTabBarHidden(false);
    this.setData({ sheetVisible: false, filterVisible: false, booking: false });
  },

  onUnload() {
    this.setTabBarHidden(false);
  },

  loadSubscribeTemplate() {
    call<any>('/config/subscribe')
      .then((res: any) => {
        if (res && res.remind) this.setData({ remindTpl: res.remind });
      })
      .catch(() => {});
  },

  /** 预约前请求一次订阅授权（必须在用户点击链路里） */
  requestRemind() {
    const tpl = this.data.remindTpl;
    if (!tpl || (this as any).__subscribed) return;
    (this as any).__subscribed = true;
    wx.requestSubscribeMessage({
      tmplIds: [tpl],
      success: () => {},
      fail: () => {},
    });
  },

  onReady() {
    const q = wx.createSelectorQuery();
    q.select('.date').boundingClientRect((r: any) => {
      if (r && r.width) this.setData({ dateItemW: r.width });
    }).exec();
  },

  onDateScroll(e: any) {
    const w = this.data.dateItemW;
    if (!w) return;
    const dates = this.data.dates;
    const idx = Math.min(dates.length - 1, Math.max(0, Math.round((e.detail.scrollLeft || 0) / w)));
    const d = dates[idx];
    if (!d) return;
    const parts = String(d.date).split('-');
    const label = parts[0] + '年' + Number(parts[1]) + '月';
    if (label !== this.data.monthLabel) this.setData({ monthLabel: label });
  },

  onShow() {
    const app: any = getApp();
    const pending = app && app.globalData && app.globalData.scheduleType;
    if (pending) {
      app.globalData.scheduleType = '';
      const idx = TYPE_IDS.indexOf(pending);
      if (idx >= 0) {
        this.setData({ activeType: idx, typeId: pending });
        this.loadCourses();
      }
    }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1, hidden: false });
    }
    // 回到页面时确保没有残留的遮罩/加载态
    this.setData({ booking: false });

    // 从预约页返回时刷新名额与「已预约」状态
    if ((this as any).__shown) {
      this.loadCourses();
      this.loadCalendar();
      return;
    }
    (this as any).__shown = true;
  },

  loadTeachers() {
    call<any>('/teachers')
      .then((res: any) => {
        const list = [{ id: '', name: '全部教练' }].concat(res.list || []);
        this.setData({ teachers: list });
      })
      .catch(() => {});
  },

  loadCalendar() {
    const dates = this.data.dates;
    if (!dates.length) return;
    call<any>('/courses/calendar', { start: dates[0].date, end: dates[dates.length - 1].date })
      .then((counts: any) => {
        const next = this.data.dates.map((d: any) => ({ ...d, hasCourse: !!(counts && counts[d.date]) }));
        this.setData({ dates: next });
      })
      .catch(() => {});
  },

  loadCourses() {
    const { activeDate, typeId, teacherId, period, onlyAvailable } = this.data;
    const activeType = this.data.activeType;
    this.setData({ loading: true, loadError: '' });
    if ((this as any).__loadTimer) clearTimeout((this as any).__loadTimer);
    (this as any).__loadTimer = setTimeout(() => {
      if (this.data.loading) this.setData({ loading: false, loadError: '请求超时（30 秒无响应）' });
    }, 30000);
    call<any>('/courses', {
      date: activeDate,
      typeId: '',
      teacherId: '',
      period: 'all',
      onlyAvailable: false,
      room: '',
    })
      .then((res: any) => {
        if ((this as any).__loadTimer) clearTimeout((this as any).__loadTimer);
        const now = Date.now();
        const list = ((res && res.list) || []).map((c: any) => {
          const ended = new Date(c.endAt).getTime() <= now;
          const started = !ended && new Date(c.startAt).getTime() <= now;
          // 已结束 / 进行中 / 已取消 的课程不可再操作
          const locked = ended || started || c.status === 'cancelled';
          return Object.assign({}, c, {
            ended,
            started,
            locked,
            stateText: ended ? '已结束' : started ? '进行中' : c.statusText,
          });
        });
        const groups = activeType === 1
          ? this.data.teachers
              .filter((x: any) => x.id && (!teacherId || x.id === teacherId))
              .map((x: any) => ({
                teacherId: x.id,
                teacherName: x.name,
                avatar: x.avatarUrl || '',
                initial: (x.name || '').slice(0, 1).toUpperCase(),
                courses: list.filter((c: any) => c.teacherId === x.id),
              }))
          : [];
        this.setData({ courses: list, groups, loading: false });
      })
      .catch((err: any) => {
        this.setData({
          courses: [],
          loading: false,
          loadError: (err && (err.message || err.code)) || '接口无响应',
        });
      });
  },

  onTypeTap(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const typeId = TYPE_IDS[index] || 'group';
    this.setData({
      activeType: index,
      typeId,
      filterTypeLabel: labelOf(TYPE_OPTIONS, typeId, '全部课程'),
      filterActive: true,
    });
    this.loadCourses();
    if (index === 2) this.loadSlots();
  },

  onRoomTap(e: any) {
    const room = e.currentTarget.dataset.room || '';
    if (room === this.data.room) return;
    this.setData({ room });
    this.loadCourses();
  },

  onDateTap(e: any) {
    const date = e.currentTarget.dataset.date;
    const dates = this.data.dates.map((d: any) => ({ ...d, active: d.date === date }));
    this.setData({
      dates,
      activeDate: date,
      dateLabel: dateLabel(date),
      monthLabel: monthLabel(date),
    });
    this.loadCourses();
  },

  openFilter() {
    this.setTabBarHidden(true);
    this.setData({
      filterVisible: true,
      draft: {
        typeId: this.data.typeId,
        teacherId: this.data.teacherId,
        period: this.data.period,
        onlyAvailable: this.data.onlyAvailable,
      },
    });
  },

  closeFilter() {
    this.setData({ filterVisible: false });
    this.setTabBarHidden(false);
  },

  onDraftType(e: any) {
    this.setData({ 'draft.typeId': e.currentTarget.dataset.key });
  },

  onRoomChip(e: any) {
    const room = e.currentTarget.dataset.room || '';
    if (room === this.data.room) return;
    this.setData({ room });
    this.loadCourses();
  },

  loadSlots() {
    const room = this.data.spaceRoom;
    const date = this.data.activeDate;
    this.setData({ selHours: [], selText: [] as any });
    call<any>('/space/slots', { date, room })
      .then((res: any) => this.setData({ slots: (res && res.list) || [] }))
      .catch(() => this.setData({ slots: [] }));
  },

  onSpaceRoom(e: any) {
    const room = e.currentTarget.dataset.room;
    if (room === this.data.spaceRoom) return;
    this.setData({ spaceRoom: room });
    this.loadSlots();
  },

  onSlotTap(e: any) {
    const ds = e.currentTarget.dataset;
    const hour = Number(ds.hour);
    const status = ds.status;
    if (status === 'mine') { wx.showToast({ title: '这个时段已预约', icon: 'none' }); return; }
    if (status !== 'free') { wx.showToast({ title: '该时段不可选', icon: 'none' }); return; }
    const list = this.data.selHours.slice();
    const i = list.indexOf(hour);
    if (i >= 0) list.splice(i, 1); else list.push(hour);
    list.sort((a, b) => a - b);
    for (let k = 1; k < list.length; k++) {
      if (list[k] - list[k - 1] !== 1) { wx.showToast({ title: '请选择连续时段', icon: 'none' }); return; }
    }
    const p = (h: number) => (h < 10 ? '0' + h : '' + h);
    this.setData({ selHours: list, selText: list.map((h) => p(h) + ':00-' + p(h + 1) + ':00') });
  },

  onSpaceBook() {
    const hours = this.data.selHours;
    if (!hours.length) return;
    wx.showModal({
      title: '确认预约场地',
      content: '「' + this.data.spaceRoom + '」' + this.data.activeDate + '\n共 ' + hours.length + ' 小时，扣 ' + hours.length + ' 课时。',
      confirmText: '预约',
      success: (r: any) => {
        if (!r.confirm) return;
        wx.showLoading({ title: '预约中', mask: true });
        const key = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        call<any>('/space/book', { date: this.data.activeDate, room: this.data.spaceRoom, hours, idempotencyKey: key }, 'POST')
          .then(() => {
            wx.hideLoading();
            wx.showToast({ title: '预约成功', icon: 'success' });
            this.setData({ selHours: [], selText: [] as any });
            this.loadSlots();
          })
          .catch((err: any) => {
            wx.hideLoading();
            wx.showModal({ title: '预约失败', content: (err && err.message) || '未知错误', showCancel: false });
          });
      },
    });
  },

  onToggleGroup(e: any) {
    const id = e.currentTarget.dataset.id;
    this.setData({ expandedId: this.data.expandedId === id ? '' : id });
  },

  onTeacherChip(e: any) {
    const id = e.currentTarget.dataset.id || '';
    const t2 = this.data.teachers.find((x: any) => x.id === id);
    this.setData({
      teacherId: id,
      filterTeacherLabel: id ? (t2 ? t2.name : '教练') : '全部教练',
      filterActive: !!(id || this.data.room),
    });
    this.loadCourses();
  },

  onDraftRoom(e: any) {
    this.setData({ 'draft.room': e.currentTarget.dataset.room || '' });
  },

  onDraftTeacher(e: any) {
    this.setData({ 'draft.teacherId': e.currentTarget.dataset.id });
  },

  onDraftPeriod(e: any) {
    this.setData({ 'draft.period': e.currentTarget.dataset.key });
  },

  onToggleAvailable() {
    this.setData({ 'draft.onlyAvailable': !this.data.draft.onlyAvailable });
  },

  resetFilter() {
    this.setData({
      draft: { typeId: '', room: '', teacherId: '', period: 'all', onlyAvailable: false },
    });
  },

  applyFilter() {
    const d = this.data.draft;
    const teacher = this.data.teachers.find((t: any) => t.id === d.teacherId);
    const typeIndex = TYPE_IDS.indexOf(d.typeId);
    this.setTabBarHidden(false);
    const roomLabel = d.room === '四明别墅教室' ? '四明别墅' : d.room === '愚园坊教室' ? '愚园坊' : '全部教室';
    const periodLabel = (PERIOD_OPTIONS.find((p) => p.key === d.period) || PERIOD_OPTIONS[0]).label;
    const summary = [roomLabel, teacher ? teacher.name : '全部教练', periodLabel].join(' · ');

    this.setData({
      filterVisible: false,
      room: d.room,
      filterSummary: summary,
      filterActive: !!(d.room || d.teacherId || d.period !== 'all'),
      typeId: d.typeId,
      teacherId: d.teacherId,
      period: d.period,
      onlyAvailable: d.onlyAvailable,
      activeType: typeIndex,
      filterTypeLabel: labelOf(TYPE_OPTIONS, d.typeId, '全部课程'),
      filterTeacherLabel: teacher ? teacher.name : '全部教练',
      filterPeriodLabel: labelOf(PERIOD_OPTIONS, d.period, '全部时段'),
      filterActive: !!(d.typeId || d.teacherId || d.period !== 'all' || d.onlyAvailable),
    });
    this.loadCourses();
  },

  onCourseTap(e: any) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.courses.find((c: any) => c.id === id);
    if (item && item.locked) {
      const text =
        item.status === 'cancelled' ? '课程已取消' : item.ended ? '课程已结束，无法预约' : '课程进行中，无法预约';
      wx.showToast({ title: text, icon: 'none' });
      return;
    }
    if (item && item.status === 'full') {
      wx.showToast({ title: '该时段已约满', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '加载中', mask: true });
    call<any>('/courses/' + id)
      .then((detail: any) => {
        wx.hideLoading();
        if (!detail) {
          wx.showToast({ title: '课程已下架', icon: 'none' });
          return;
        }
        this.setData({ detail: this.decorateDetail(detail), sheetVisible: true });
        this.setTabBarHidden(true);
      })
      .catch((err: any) => {
        wx.hideLoading();
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
  },

  decorateDetail(d: any) {
    let btnText = '立即预约';
    let btnDisabled = false;
    if (d.myBookingId) {
      btnText = '查看我的预约';
    } else if (!d.canBook) {
      btnDisabled = true;
      btnText = d.blockReason || '不可预约';
    }
    return Object.assign({}, d, { btnText, btnDisabled });
  },

  setTabBarHidden(hidden: boolean) {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden });
    }
  },

  closeSheet() {
    this.setData({ sheetVisible: false });
    this.setTabBarHidden(false);
  },

  noop() {},

  onBook() {
    const d = this.data.detail;
    if (!d || this.data.booking) return;

    if (d.myBookingId) {
      this.closeSheet();
      wx.navigateTo({ url: '/pages/booking/list' });
      return;
    }
    if (!d.canBook) return;

    this.requestRemind();
    this.setData({ booking: true });
    const key = Date.now() + '_' + Math.random().toString(36).slice(2, 8);

    // 超时兜底：网络异常时不至于永远卡在「提交中」
    const guard = setTimeout(() => {
      if (this.data.booking) {
        this.setData({ booking: false });
        wx.showToast({ title: '网络超时，请重试', icon: 'none' });
      }
    }, 15000);

    call<any>('/bookings', { courseId: d.id, idempotencyKey: key }, 'POST')
      .then(() => {
        clearTimeout(guard);
        this.setData({ booking: false });
        wx.showToast({ title: '预约成功', icon: 'success' });
        this.closeSheet();
        this.loadCourses();
        this.loadCalendar();
        setTimeout(() => wx.navigateTo({ url: '/pages/booking/list' }), 700);
      })
      .catch((err: any) => {
        clearTimeout(guard);
        this.setData({ booking: false });
        const code = err && err.code;
        if (code === 1002) {
          wx.showModal({
            title: '需要授权手机号',
            content: '预约前请先在「个人中心」授权手机号',
            confirmText: '去授权',
            success: (r: any) => {
              if (r.confirm) wx.switchTab({ url: '/pages/mine/index' });
            },
          });
          return;
        }
        if (code === 2005) {
          wx.showModal({
            title: '课时不足',
            content: '当前剩余课时不足，请联系门店充值后再预约',
            showCancel: false,
          });
          return;
        }
        if (code === 2002) {
          wx.showToast({ title: '手慢了，刚刚约满', icon: 'none' });
          this.closeSheet();
          this.loadCourses();
          return;
        }
        wx.showToast({ title: (err && err.message) || '预约失败', icon: 'none' });
      });
  },

  onShareAppMessage() {
    return { title: COPY.brand + ' · 课程预约', path: '/pages/schedule/index' };
  },
});

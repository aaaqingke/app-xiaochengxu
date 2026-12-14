import { mcall } from '../../utils/api';
import { guardMerchant } from '../../utils/guard';
import { pad } from '../../../utils/format';

const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
const STATUS_TEXT: Record<number, string> = { 1: '已发布', 2: '已取消', 4: '草稿' };

function startOfWeek(d: Date) {
  const day = (d.getDay() + 6) % 7;
  const m = new Date(d);
  m.setDate(d.getDate() - day);
  m.setHours(0, 0, 0, 0);
  return m;
}

function dateStr(d: Date) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function hhmm(mins: number) {
  return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60);
}

/** 今天的下一个整点时段；排不下（超过 21:00）返回 null */
function nextSlot() {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = Math.ceil((nowMin + 10) / 60) * 60;
  if (start + 60 > 21 * 60) return null;
  return { start, end: start + 60 };
}

Page({
  data: {
    days: [] as any[],
    weekOffset: 0,
    activeDate: '',
    list: [] as any[],
    loading: true,
    teachers: [] as any[],
    rooms: ['四明别墅教室', '愚园坊教室'],
    typeNames: ['团课', '私教', '场地'],
    typeIds: ['group', 'private', 'space'],
    typeIndex: 0,
    roomIndex: 0,
    teacherIndex: 0,

    sheetVisible: false,
    editingId: '',
    form: { title: '', courseDate: '', startTime: '09:00', endTime: '10:00', teacherId: '', capacity: 2, room: '四明别墅教室', publishNow: true },
    saving: false,
  },

  onLoad() {
    this.buildWeek(0);
  },

  onShow() {
    guardMerchant();
    if (this.data.activeDate) this.load();
  },

  buildWeek(offset: number) {
    const base = startOfWeek(new Date());
    base.setDate(base.getDate() + offset * 7);
    const todayStr = dateStr(new Date());
    const days: any[] = [];
    let activeIndex = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getTime() + i * 86400000);
      const ds = dateStr(d);
      if (ds === todayStr) activeIndex = i;
      days.push({ date: ds, week: WEEK[i], day: d.getDate(), active: false });
    }
    days[activeIndex].active = true;
    this.setData({ days, weekOffset: offset, activeDate: days[activeIndex].date });
    if ((this as any).__autoAdd) {
      (this as any).__autoAdd = false;
      setTimeout(() => this.onAdd(), 260);
    }
    this.load();
    this.loadTeachers();
  },

  loadTeachers() {
    mcall<any>('/teachers')
      .then((res: any) => {
        const teachers = res.list || [];
        this.setData({ teachers, 'form.teacherId': teachers.length ? teachers[0].id : '' });
      })
      .catch(() => {});
  },

  load() {
    this.setData({ loading: true });
    mcall<any>('/admin/courses', { date: this.data.activeDate })
      .then((res: any) => {
        const now = Date.now();
        const list = (res.list || []).map((c: any) => {
          const started = new Date(c.startAt).getTime() <= now;
          return {
            ...c,
            started,
            // 已开始/已结束的课程不可再改动
            editable: !started,
            statusText: started && c.status === 1 ? '已结束' : STATUS_TEXT[c.status] || '未知',
            statusClass: c.status === 1 ? 'is-on' : c.status === 2 ? 'is-off' : 'is-draft',
          };
        });
        this.setData({ list, loading: false });
      })
      .catch((err: any) => {
        this.setData({ list: [], loading: false });
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
  },

  prevWeek() {
    this.buildWeek(this.data.weekOffset - 1);
  },
  nextWeek() {
    this.buildWeek(this.data.weekOffset + 1);
  },
  thisWeek() {
    this.buildWeek(0);
  },

  onDay(e: any) {
    const date = e.currentTarget.dataset.date;
    this.setData({
      days: this.data.days.map((d: any) => ({ ...d, active: d.date === date })),
      activeDate: date,
    });
    this.load();
  },

  onSeed() {
    wx.showModal({
      title: '生成课表',
      content: '将按门店周课表模板，生成未来 14 天的课程（约 100 节）。已存在的课程会被覆盖，确认继续？',
      success: (r: any) => {
        if (!r.confirm) return;
        wx.showLoading({ title: '生成中', mask: true });
        const week = Number(wx.getStorageSync('seedWeek') || 0) % 4;
        mcall<any>('/admin/seed-courses', { start: week * 7 }, 'POST')
          .then((res: any) => {
            wx.hideLoading();
            const data = (res && res.data) || res || {};
            wx.setStorageSync('seedWeek', week + 1);
            wx.showToast({
              title: '第 ' + (week + 1) + ' 周：' + (data.courses || 0) + ' 节',
              icon: 'none',
            });
            // 生成后回到本周今天，避免停在没有课的日期看着像没生成
            this.buildWeek(0);
          })
          .catch((err: any) => {
            wx.hideLoading();
            wx.showModal({
              title: '生成失败',
              content: (err && err.message) || '请确认 init 云函数已部署',
              showCancel: false,
            });
          });
      },
    });
  },

  onExport() {
    const list = this.data.list;
    if (!list.length) {
      wx.showToast({ title: '这天还没有课', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '生成中', mask: true });
    const query = wx.createSelectorQuery();
    query
      .select('#poster')
      .fields({ node: true, size: true })
      .exec((res: any) => {
        const canvas = res && res[0] && res[0].node;
        if (!canvas) {
          wx.hideLoading();
          wx.showToast({ title: '画布初始化失败', icon: 'none' });
          return;
        }

        const dpr = 2;
        const W = 750;
        const rowH = 118;
        const H = 220 + rowH * list.length + 120;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        // 背景
        ctx.fillStyle = '#FAF8F5';
        ctx.fillRect(0, 0, W, H);

        // 头部
        ctx.fillStyle = '#5F735F';
        ctx.fillRect(0, 0, W, 180);
        ctx.fillStyle = '#F7F4EE';
        ctx.font = '600 40px sans-serif';
        ctx.fillText('ST Alive 普拉提工作室', 40, 78);
        ctx.font = '24px sans-serif';
        ctx.fillText(this.data.activeDate + ' · 课表', 40, 124);

        // 课程行
        list.forEach((c: any, i: number) => {
          const y = 210 + i * rowH;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(32, y, W - 64, rowH - 16);

          ctx.fillStyle = '#5F735F';
          ctx.font = '600 28px sans-serif';
          ctx.fillText(c.timeText, 56, y + 48);

          ctx.fillStyle = '#23211F';
          ctx.font = '600 30px sans-serif';
          ctx.fillText(String(c.title).slice(0, 16), 230, y + 46);

          ctx.fillStyle = '#9C968E';
          ctx.font = '22px sans-serif';
          ctx.fillText(
            (c.teacherName || '') + ' · ' + (c.room || '') + ' · 已约 ' + c.bookedCount + '/' + c.capacity,
            230,
            y + 84
          );
        });

        // 页脚
        ctx.fillStyle = '#B9B2A6';
        ctx.font = '22px sans-serif';
        ctx.fillText('愚园路 576 弄 47 号 1 楼', 40, H - 56);

        wx.canvasToTempFilePath({
          canvas,
          success: (r: any) => {
            wx.hideLoading();
            wx.saveImageToPhotosAlbum({
              filePath: r.tempFilePath,
              success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
              fail: () => wx.showToast({ title: '未授权相册，已生成图片', icon: 'none' }),
            });
          },
          fail: () => {
            wx.hideLoading();
            wx.showToast({ title: '导出失败', icon: 'none' });
          },
        });
      });
  },

  onAdd() {
    const teachers = this.data.teachers;
    const todayStr = dateStr(new Date());
    let date = this.data.activeDate;
    let startTime = '09:00';
    let endTime = '10:00';

    if (date < todayStr) date = todayStr;

    if (date === todayStr) {
      const slot = nextSlot();
      if (slot) {
        startTime = hhmm(slot.start);
        endTime = hhmm(slot.end);
      } else {
        date = dateStr(new Date(Date.now() + 86400000));
      }
    }

    this.setData({
      sheetVisible: true,
      editingId: '',
      roomIndex: 0,
      typeIndex: 0,
      form: {
        title: '',
        courseDate: date,
        startTime,
        endTime,
        teacherId: teachers.length ? teachers[0].id : '',
        capacity: 2,
        room: '四明别墅教室',
        publishNow: true,
      },
    });
  },

  onEdit(e: any) {
    const id = e.currentTarget.dataset.id;
    const c = this.data.list.find((i: any) => i.id === id);
    if (!c) return;
    if (!c.editable) {
      wx.showToast({ title: '课程已开始，不能修改', icon: 'none' });
      return;
    }
    const parts = String(c.timeText || '09:00-10:00').split('-');
    const idx = Math.max(0, this.data.teachers.findIndex((t: any) => t.id === c.teacherId));
    this.setData({
      sheetVisible: true,
      editingId: id,
      teacherIndex: idx,
      roomIndex: Math.max(0, this.data.rooms.indexOf(c.room || this.data.rooms[0])),
      typeIndex: Math.max(0, this.data.typeIds.indexOf(c.courseTypeId || 'group')),
      form: {
        title: c.title,
        courseDate: c.courseDate,
        startTime: parts[0] || '09:00',
        endTime: parts[1] || '10:00',
        teacherId: c.teacherId,
        capacity: c.capacity,
        room: c.room || '',
        publishNow: c.status === 1,
      },
    });
  },

  closeSheet() {
    this.setData({ sheetVisible: false });
  },

  noop() {},

  onTitle(e: any) {
    this.setData({ 'form.title': e.detail.value });
  },
  onDate(e: any) {
    this.setData({ 'form.courseDate': e.detail.value });
  },
  onStart(e: any) {
    this.setData({ 'form.startTime': e.detail.value });
  },
  onEnd(e: any) {
    this.setData({ 'form.endTime': e.detail.value });
  },
  onTeacher(e: any) {
    const idx = Number(e.detail.value);
    this.setData({ teacherIndex: idx, 'form.teacherId': this.data.teachers[idx].id });
  },
  onCapacity(e: any) {
    this.setData({ 'form.capacity': Number(e.detail.value) || 0 });
  },
  onCourseType(e: any) {
    const idx = Number(e.detail.value) || 0;
    this.setData({ typeIndex: idx, 'form.courseTypeId': this.data.typeIds[idx] });
  },

  onRoom(e: any) {
    this.setData({ 'form.room': e.detail.value });
  },
  onPublishNow(e: any) {
    this.setData({ 'form.publishNow': e.detail.value });
  },

  onSave() {
    const f = this.data.form;
    if (!f.title.trim()) {
      wx.showToast({ title: '请填写课程名称', icon: 'none' });
      return;
    }
    if (!f.teacherId) {
      wx.showToast({ title: '请选择教练', icon: 'none' });
      return;
    }
    if (f.endTime <= f.startTime) {
      wx.showToast({ title: '结束时间需晚于开始时间', icon: 'none' });
      return;
    }

    const startAt = new Date(f.courseDate + 'T' + f.startTime + ':00+08:00').getTime();
    if (startAt <= Date.now()) {
      wx.showToast({ title: '开始时间已过，请换一个时段', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    const body = {
      title: f.title,
      courseDate: f.courseDate,
      startTime: f.startTime,
      endTime: f.endTime,
      teacherId: f.teacherId,
      capacity: f.capacity,
      room: f.room,
      consumedHours: 1,
      bookingClosed: false,
    };

    const task = this.data.editingId
      ? mcall<any>('/admin/courses/' + this.data.editingId, body, 'PUT')
      : mcall<any>('/admin/courses', body, 'POST');

    task
      .then((res: any) => {
        const id = this.data.editingId || res.id;
        if (!f.publishNow) return null;
        return mcall<any>('/admin/courses/' + id + '/publish', {}, 'POST').catch((e: any) => ({ publishError: e }));
      })
      .then((r: any) => {
        this.setData({ saving: false, sheetVisible: false });
        if (r && r.publishError) {
          wx.showToast({ title: '已存为草稿：' + ((r.publishError && r.publishError.message) || '发布失败'), icon: 'none' });
        } else {
          wx.showToast({ title: '已保存', icon: 'success' });
        }
        this.jumpToDate(f.courseDate);
      })
      .catch((err: any) => {
        this.setData({ saving: false });
        wx.showModal({
          title: '保存失败',
          content: ((err && err.message) || '未知错误') + '\n(code ' + ((err && err.code) || '-') + ')',
          showCancel: false,
        });
      });
  },

  jumpToDate(date: string) {
    const target = new Date(date + 'T00:00:00');
    const base = startOfWeek(target);
    const diff = Math.round((base.getTime() - startOfWeek(new Date()).getTime()) / (7 * 86400000));
    const current = this.data.weekOffset;
    if (diff !== current) {
      this.buildWeek(diff);
    }
    const days = this.data.days.map((d: any) => ({ ...d, active: d.date === date }));
    this.setData({ days, activeDate: date });
    this.load();
  },

  onPublish(e: any) {
    const id = e.currentTarget.dataset.id;
    const course = this.data.list.find((c: any) => c.id === id);
    if (!course) return;
    wx.showModal({
      title: '发布课程',
      content: '确认发布「' + course.title + ' ' + course.timeText + '」？发布后会员即可预约。',
      confirmText: '发布',
      confirmColor: '#5F735F',
      success: (r: any) => {
        if (!r.confirm) return;
        mcall<any>('/admin/courses/' + id + '/publish', {}, 'POST')
          .then(() => {
            wx.showToast({ title: '已发布', icon: 'success' });
            this.load();
          })
          .catch((err: any) => wx.showModal({ title: '发布失败', content: (err && err.message) || '未知错误', showCancel: false }));
      },
    });
  },

  onPublishLegacy(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '发布课程',
      content: '发布后用户端立即可见并可预约，确认发布？',
      success: (r: any) => {
        if (!r.confirm) return;
        mcall<any>('/admin/courses/' + id + '/publish', {}, 'POST')
          .then(() => {
            wx.showToast({ title: '已发布', icon: 'success' });
            this.load();
          })
          .catch((err: any) => wx.showToast({ title: (err && err.message) || '发布失败', icon: 'none' }));
      },
    });
  },

  onCancelCourse(e: any) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '取消课程',
      editable: true,
      placeholderText: '取消原因（可不填）',
      content: '',
      confirmText: '取消课程',
      confirmColor: '#E5484D',
      success: (r: any) => {
        if (!r.confirm) return;
        const reason = (r.content || '').trim();
        wx.showLoading({ title: '取消中', mask: true });
        mcall<any>('/admin/courses/' + id + '/cancel', { reason }, 'POST')
          .then((res: any) => {
            wx.hideLoading();
            wx.showToast({ title: '已取消，退课 ' + (res.cancelledBookings || 0) + ' 人', icon: 'none' });
            this.load();
          })
          .catch((err: any) => {
            wx.hideLoading();
            wx.showModal({ title: '取消失败', content: (err && err.message) || '未知错误', showCancel: false });
          });
      },
    });
  },
});

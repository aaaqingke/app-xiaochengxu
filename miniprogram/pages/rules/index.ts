import { call } from '../../utils/request';
import { COPY } from '../../utils/copy';

Page({
  data: {
    brand: COPY.brand,
    phone: COPY.venuePhone,
    cancelDeadlineHours: 2,
    monthlyCancelLimit: 1,
    noShowGraceMinutes: 30,
  },

  onLoad() {
    call<any>('/config/public')
      .then((res: any) => {
        const r = (res && res.rules) || {};
        this.setData({
          cancelDeadlineHours: r.cancelDeadlineHours || 2,
          monthlyCancelLimit: r.monthlyCancelLimit || 1,
          noShowGraceMinutes: r.noShowGraceMinutes || 30,
        });
      })
      .catch(() => {});
  },

  onCall() {
    wx.makePhoneCall({ phoneNumber: this.data.phone });
  },
});

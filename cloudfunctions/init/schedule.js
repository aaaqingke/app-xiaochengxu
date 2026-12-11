/**
 * 每周课表模板（来自门店 12 月课表海报）
 * day: 1=周一 … 7=周日
 * type: v2=1V2 Reformer / v3=1V3 Reformer / custom=双人定制
 */
const WEEKLY = [
  {
    "day": 1,
    "start": "10:15",
    "end": "11:15",
    "title": "脊柱灵活",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "11:55",
    "end": "12:55",
    "title": "深层核心训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "13:10",
    "end": "14:10",
    "title": "全身整合",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "14:15",
    "end": "15:15",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "15:30",
    "end": "16:30",
    "title": "臀腿训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "18:30",
    "end": "19:30",
    "title": "肩背训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 1,
    "start": "19:35",
    "end": "20:35",
    "title": "全身整合",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "09:00",
    "end": "10:00",
    "title": "脊柱灵活",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "11:30",
    "end": "12:30",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "13:10",
    "end": "14:10",
    "title": "基础入门",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "14:15",
    "end": "15:15",
    "title": "深层核心训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "15:30",
    "end": "16:30",
    "title": "肩背训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "16:30",
    "end": "17:30",
    "title": "臀腿训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "19:15",
    "end": "20:15",
    "title": "双人定制",
    "teacher": "t_cici",
    "cap": 2,
    "type": "custom"
  },
  {
    "day": 2,
    "start": "19:35",
    "end": "20:35",
    "title": "臀腿训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 2,
    "start": "20:15",
    "end": "21:15",
    "title": "双人定制",
    "teacher": "t_cici",
    "cap": 2,
    "type": "custom"
  },
  {
    "day": 3,
    "start": "09:00",
    "end": "10:00",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "10:15",
    "end": "11:15",
    "title": "深层核心训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "11:30",
    "end": "12:30",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "11:55",
    "end": "12:55",
    "title": "全身整合",
    "teacher": "t_cici",
    "cap": 3,
    "type": "v3"
  },
  {
    "day": 3,
    "start": "13:10",
    "end": "14:10",
    "title": "臀腿训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "14:15",
    "end": "15:15",
    "title": "深层核心训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "15:30",
    "end": "16:30",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 3,
    "start": "18:30",
    "end": "19:30",
    "title": "双人定制",
    "teacher": "t_mino",
    "cap": 2,
    "type": "custom"
  },
  {
    "day": 3,
    "start": "18:30",
    "end": "19:30",
    "title": "全身整合",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "09:00",
    "end": "10:00",
    "title": "脊柱灵活",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "10:15",
    "end": "11:15",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "11:55",
    "end": "12:55",
    "title": "基础入门",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "13:10",
    "end": "14:10",
    "title": "臀腿训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "16:15",
    "end": "17:15",
    "title": "肩背训练",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 4,
    "start": "18:30",
    "end": "19:30",
    "title": "臀腿训练",
    "teacher": "t_cici",
    "cap": 3,
    "type": "v3"
  },
  {
    "day": 4,
    "start": "19:35",
    "end": "20:35",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "09:00",
    "end": "10:00",
    "title": "深层核心训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "10:15",
    "end": "11:15",
    "title": "臂腿训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "14:15",
    "end": "15:15",
    "title": "肩背训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "15:30",
    "end": "16:30",
    "title": "深层核心训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "16:45",
    "end": "17:45",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "17:50",
    "end": "18:50",
    "title": "臀腿训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "18:30",
    "end": "19:30",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 5,
    "start": "19:35",
    "end": "20:35",
    "title": "臀腿训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "11:45",
    "end": "12:45",
    "title": "肩背训练",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "13:00",
    "end": "14:00",
    "title": "全身整合",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "14:15",
    "end": "15:15",
    "title": "深层核心训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "15:30",
    "end": "16:30",
    "title": "臀腿训练",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "16:30",
    "end": "17:30",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 6,
    "start": "19:00",
    "end": "20:00",
    "title": "肩背训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 7,
    "start": "10:15",
    "end": "11:15",
    "title": "肩背训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 7,
    "start": "12:15",
    "end": "13:15",
    "title": "全身整合",
    "teacher": "t_meiqiao",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 7,
    "start": "15:30",
    "end": "16:30",
    "title": "脊柱灵活",
    "teacher": "t_limi",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 7,
    "start": "17:45",
    "end": "18:45",
    "title": "臀腿训练",
    "teacher": "t_mino",
    "cap": 2,
    "type": "v2"
  },
  {
    "day": 7,
    "start": "19:00",
    "end": "20:00",
    "title": "臀腿训练",
    "teacher": "t_xiaoxiao",
    "cap": 2,
    "type": "v2"
  }
];

module.exports = { WEEKLY };

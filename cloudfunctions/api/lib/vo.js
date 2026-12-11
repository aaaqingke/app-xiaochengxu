const LEVELS = {
  1: { code: 'silver', name: '银卡会员', badgeColor: '#8E9A8B' },
  2: { code: 'gold', name: '金卡会员', badgeColor: '#C2A87C' },
  3: { code: 'black', name: '黑卡会员', badgeColor: '#2E2B28' },
};

function userVO(user) {
  if (!user) return null;
  const level = LEVELS[user.memberLevelId] || LEVELS[1];
  return {
    id: user._id,
    nickname: user.nickname || '',
    avatarUrl: user.avatarUrl || '',
    phoneMasked: user.phoneMasked || '',
    phoneAuthorized: !!user.phoneAuthAt,
    memberLevel: level,
    remainingHours: user.remainingHours || 0,
    totalHours: user.totalHours || 0,
    totalDays: user.totalDays || 0,
    totalTimes: user.totalTimes || 0,
    month: user.month || { times: 0, days: 0, duration: 0 },
    gender: user.gender || 0,
    age: user.age || 0,
    height: user.height || 0,
    weight: user.weight || 0,
    monthlyTarget: user.monthlyTarget || 0,
    goal: user.goal || '',
  };
}

module.exports = { userVO, LEVELS };

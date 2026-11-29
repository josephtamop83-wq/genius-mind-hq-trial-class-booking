/* Genius Mind HQ – trial class packages, branches and bank details (public info only). */
var TRIAL = {
  ORIGINAL_PRICE: 100,
  MAX_KIDS: 5,
  BANK: { name: 'EVO EDUCATIONS SDN BHD', bank: 'UOB', account: '260-305-6010' },
  CONTACT: '010-708 2796',
  MODES: [
    { id: 'online', en: 'Master Zoom (Online Trial Class)', zh: 'Master Zoom（网上试课）' },
    { id: 'physical', en: 'Memoschool (Physical Trial Class)', zh: 'Memoschool（实体试课，到分行上课）' }
  ],
  LANGS: [{ id: 'English', en: 'English', zh: '英文' }, { id: 'Chinese', en: 'Chinese', zh: '中文' }],
  PACKAGES: [
    { id: 'brain90', en: '90 min Brain Activation', zh: '90 分钟大脑激活', price: 39, was: 100 },
    { id: 'speedhack', en: 'speedHACK Trial Class', zh: 'speedHACK 试课', price: 39, was: 100 },
    { id: 'hellohack', en: 'helloHack Trial Class', zh: 'helloHack 试课', price: 100 },
    { id: 'memokid', en: 'memoKID Trial Class', zh: 'memoKID 试课', price: 39, was: 100 }
  ],
  // Source: memoschool.com branch listings (Nov 2026). Edit here to add / remove a branch.
  BRANCHES: [
    { state: 'Selangor', zh: '雪兰莪', list: [
      'Damansara, Petaling Jaya (HQ)', 'Puchong Jaya', 'Kajang Jade Hills', 'Mahkota Cheras', 'Ampang', 'Klang',
      'Kota Kemuning', 'Setia Taipan, Shah Alam', 'Eco Ardence, Shah Alam', 'Rimbayu'] },
    { state: 'Kuala Lumpur', zh: '吉隆坡', list: ['Kepong', 'Sri Damansara', 'Bukit Jalil', 'Cheras – Taman Billion'] },
    { state: 'Negeri Sembilan', zh: '森美兰', list: ['Seremban'] },
    { state: 'Johor', zh: '柔佛', list: ['Johor – Skudai', 'Johor – Taman Gaya', 'Johor – Crest Austin'] },
    { state: 'Penang', zh: '槟城', list: [
      'Penang Island – Jelutong', 'Penang Island – Bayan Lepas', 'Butterworth', 'Penang – Bukit Mertajam',
      'Penang – Simpang Ampat', 'Penang – Nibong Tebal'] },
    { state: 'Kedah', zh: '吉打', list: ['Kedah – Sungai Petani'] },
    { state: 'Kelantan', zh: '吉兰丹', list: ['Kelantan – Kota Bharu'] },
    { state: 'Sarawak', zh: '砂拉越', list: ['Sarawak – Kuching TT3', 'Sarawak – Saradise Kuching', 'Sarawak – Batu Kawa', 'Sarawak – Sibu'] },
    { state: 'Sabah', zh: '沙巴', list: ['Sabah – Kota Kinabalu', 'Sabah – Sandakan'] }
  ]
};

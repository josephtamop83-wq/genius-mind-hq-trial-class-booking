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
  ],
  // Branch addresses (memoschool.com, Dec 2026). slug = link that preselects a branch: msp.html?branch=<slug>
  BRANCH_INFO: {
    "Damansara, Petaling Jaya (HQ)": { slug: "damansara-pj-hq", addr: "D-1-57, Block Dahlia, 10 Boulevard, Lebuhraya Sprint, PJU 6A, 47400 Petaling Jaya, Selangor" },
    "Puchong Jaya": { slug: "puchong-jaya", addr: "No. 63-1, Jalan OP 1/2, One Puchong Business Park, 47160 Puchong, Selangor" },
    "Kajang Jade Hills": { slug: "kajang-jade-hills", addr: "No. 15-2, Jalan Dataran Jade 7, Dataran Jade, Jade Hills, 43000 Kajang, Selangor" },
    "Mahkota Cheras": { slug: "mahkota-cheras", addr: "63-2, Jalan Temenggung 21/9, Seksyen 9, Bandar Mahkota Cheras, 43200 Selangor" },
    "Ampang": { slug: "ampang", addr: "154, Jalan Besar Ampang, Pekan Ampang, 68000 Ampang, Selangor" },
    "Klang": { slug: "klang", addr: "79-1, Jalan Batu Nilam 4, Bandar Bukit Tinggi 1, 41200 Klang, Selangor" },
    "Kota Kemuning": { slug: "kota-kemuning", addr: "21, 1st Floor, Jalan Anggerik Vanilla N 31/N, Kota Kemuning, 40460 Shah Alam, Selangor" },
    "Setia Taipan, Shah Alam": { slug: "setia-taipan", addr: "No. 21-1, Jalan Setia Utama U13/AR, Setia Alam, Seksyen U13, 40170 Shah Alam, Selangor" },
    "Eco Ardence, Shah Alam": { slug: "eco-ardence", addr: "6-1, Jalan Eco Ardence B U12/36B, Eco Ardence Crest, Seksyen U12, 40170 Shah Alam, Selangor" },
    "Rimbayu": { slug: "rimbayu", addr: "Blossom Square, 56-2, Jalan Flora 1/1, Bandar Rimbayu, 42500 Telok Panglima Garang, Selangor" },
    "Kepong": { slug: "kepong", addr: "28-2, Jalan Metro Perdana Barat 2, Taman Usahawan Kepong, Kepong Utara, 52100 Kuala Lumpur" },
    "Sri Damansara": { slug: "sri-damansara", addr: "37-2 (Second Floor), Jalan Tanjung SD 13/2, Bandar Sri Damansara, 52200 Kuala Lumpur" },
    "Bukit Jalil": { slug: "bukit-jalil", addr: "22-2, Jalan Jalil Jaya 6, Jalil Link, 57000 Bukit Jalil, Kuala Lumpur" },
    "Cheras – Taman Billion": { slug: "cheras", addr: "28-B, Jalan Siput Akek, Taman Billion, 56100 Kuala Lumpur" },
    "Seremban": { slug: "seremban", addr: "No. 15-1 (1st Floor), Jalan S2 B15, Pusat Perdagangan Seremban 2, 70300 Seremban, Negeri Sembilan" },
    "Johor – Skudai": { slug: "johor-skudai", addr: "123A, Jalan Sutera Tanjung 8/2, Taman Sutera Utama, 81300 Skudai, Johor" },
    "Johor – Taman Gaya": { slug: "johor-taman-gaya", addr: "116A, Jalan Gaya 1, Taman Gaya, 81800 Ulu Tiram, Johor" },
    "Johor – Crest Austin": { slug: "johor-crest-austin", addr: "21-02, Jalan Jaya Putra 7/6, Bandar Jaya Putra, 81100 Johor Bahru, Johor" },
    "Penang Island – Jelutong": { slug: "penang-jelutong", addr: "No. 1-L4-08 & 1-L4-09, Metro Avenue, Lintang Hajjah Rehmah, 11600 Bandar Jelutong, Pulau Pinang" },
    "Penang Island – Bayan Lepas": { slug: "penang-bayan-lepas", addr: "27-C, Sunway Prima, Lintang Sungai Tiram 5, 11900 Bayan Lepas, Pulau Pinang" },
    "Butterworth": { slug: "butterworth", addr: "135, Jalan Oren, 13000 Butterworth, Pulau Pinang" },
    "Penang – Bukit Mertajam": { slug: "penang-bukit-mertajam", addr: "1-G, Medan Seri Impian 2, Pusat Perniagaan Seri Impian, 14000 Bukit Mertajam, Pulau Pinang" },
    "Penang – Simpang Ampat": { slug: "penang-simpang-ampat", addr: "No. 21, 1st Floor, Lorong 22/SS1, Bandar Tasek Mutiara, 14120 Simpang Ampat, Pulau Pinang" },
    "Penang – Nibong Tebal": { slug: "penang-nibong-tebal", addr: "2nd Floor, No. 2, Lorong Santuari Merbok 2, Taman Santuari Merbok, 14300 Nibong Tebal, Pulau Pinang" },
    "Kedah – Sungai Petani": { slug: "kedah-sungai-petani", addr: "No. 5, Tingkat 1, Jalan 2 Aman Square, 08000 Sungai Petani, Kedah" },
    "Kelantan – Kota Bharu": { slug: "kelantan", addr: "PT 391, 2nd Floor, Jalan Pengkalan Chepa, Seksyen 12, 15400 Kota Bharu, Kelantan" },
    "Sarawak – Kuching TT3": { slug: "kuching-tt3", addr: "Phase 3, 1st Floor, 61, Jalan Canna, Jalan Tabuan Tranquility, 93350 Kuching, Sarawak" },
    "Sarawak – Saradise Kuching": { slug: "kuching-saradise", addr: "2nd Floor, Block C1 Saradise, Lot 19545, SL38 Shophouses, Jalan Stutong, Jalan Saradise, 93350 Kuching, Sarawak" },
    "Sarawak – Batu Kawa": { slug: "kuching-batu-kawa", addr: "No. 67, Survey Lot 25, Lorong 2A1A, Jalan Pines Square, Jalan Batu Kawa, 93250 Kuching, Sarawak" },
    "Sarawak – Sibu": { slug: "sibu", addr: "No. 22, 1st Floor, Jalan Upper Lanang, Suria Permata Commercial Centre, 96000 Sibu, Sarawak" },
    "Sabah – Kota Kinabalu": { slug: "kota-kinabalu", addr: "Lot 8, First Floor, Lido Plaza 2, Jalan Nosoob Hungab, Penampang, 88300 Kota Kinabalu, Sabah" },
    "Sabah – Sandakan": { slug: "sandakan", addr: "Lot 73, Block 6, 1st Floor, Mile 4 Prima Square, 90000 Sandakan, Sabah" }
  }
};

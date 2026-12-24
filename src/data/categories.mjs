// Структура каталогу. "api" описує, як отримати товари з бекенду:
//   { series: [...] }  -> POST /getModels { subcategory } для кожної серії
//   { products: "..." } -> POST /getProducts { name }
// Серії теплових насосів (локальний розділ). match: назва серії з картки товару на cooperhunter-centre.com.ua.
export const heatPumpSeries = [
  { slug: 'unitherm-3-split', title: 'Unitherm 3 Split R32', match: /^unitherm 3(\(4\))? split/i },
  { slug: 'unitherm-3-all-in-one', title: 'Unitherm 3 All-in-one R32', match: /^unitherm 3 all-in-one/i },
  { slug: 'unitherm-monotype', title: 'Unitherm Monotype', match: /^unitherm monotype/i },
  { slug: 'unitherm-5', title: 'Unitherm 5', match: /^unitherm 5/i },
  { slug: 'unitherm-2', title: 'Unitherm 2', match: /^unitherm 2/i },
  { slug: 'easy-therm', title: 'Easy Therm', match: /^easy therm/i },
  { slug: 'ecopower-r290', title: 'Ecopower R290', match: /^ecopower r290/i },
  { slug: 'ecopower-pro', title: 'Ecopower Pro', match: /^ecopower pro/i },
  { slug: 'hyperpower', title: 'Hyperpower', match: /^hyperpower/i },
  { slug: 'evipower-premium-inverter', title: 'Evipower Premium Inverter', match: /^evipower premium/i },
  { slug: 'evipower-inverter', title: 'Evipower Inverter', match: /^evipower inverter/i },
  { slug: 'evipower', title: 'Evipower', match: /^evipower$/i },
  { slug: 'promyslovi', title: 'Промислові', match: /^$/ },
  { slug: 'turbo-inverter-baseiny', title: 'Turbo Inverter для басейнів', match: /^turbo inverter/i },
  { slug: 'boost-inverter-baseiny', title: 'Boost Inverter для басейнів', match: /^boost inverter/i },
];

export const categories = [
  {
    slug: 'nastinni-kondytsionery',
    noun: 'Кондиціонер',
    title: 'Настінні кондиціонери',
    short: 'Настінні',
    legacy: 'Wall_Conditioners',
    image: 'wall-conditioners',
    description: 'Інверторні настінні спліт-системи Cooper&Hunter для квартири, будинку та офісу. Є моделі з обігрівом до -30 °C, Wi-Fi та класом до A+++.',
    series: [
      { api: 'Vital', slug: 'vital', title: 'Vital Inverter NG', pdf: 'Vital' },
      { api: 'Veritas', slug: 'veritas', title: 'Veritas NG', pdf: 'Veritas' },
      { api: 'Arctic', slug: 'arctic', title: 'Arctic NG Inverter', pdf: 'Arctic' },
      { api: 'Arctic Plus', slug: 'arctic-plus', title: 'Arctic Plus Inverter Wi-Fi', pdf: 'Arctic Plus' },
      { api: 'Daytona', slug: 'daytona', title: 'Daytona Inverter', pdf: 'Daytona' },
      { api: 'Supreme Continental', slug: 'supreme-continental', title: 'Supreme Continental Inverter', pdf: 'Supreme Continental' },
      { api: 'Majesty', slug: 'majesty', title: 'Majesty', pdf: 'Majesty' },
      { api: 'VIP', slug: 'vip', title: 'VIP Inverter', pdf: 'VIP' },
      { api: 'Supreme', slug: 'supreme', title: 'Supreme Inverter', pdf: 'Supreme' },
      { api: 'Nature', slug: 'nature', title: 'Nature Inverter', pdf: 'Nature' },
      { api: 'Consol', slug: 'konsolni', title: 'Консольні', pdf: 'Consol' },
    ],
  },
  {
    slug: 'multy-split-systemy',
    noun: 'Блок мульти-спліт',
    title: 'Мульти-спліт системи',
    short: 'Мульти-спліт',
    legacy: 'Multi_split_Systems',
    image: 'multi-split-systems',
    description: 'Один зовнішній блок і кілька внутрішніх: настінні, касетні, консольні та канальні блоки Cooper&Hunter для кількох кімнат.',
    series: [
      { api: 'External', slug: 'zovnishni-bloky', title: 'Зовнішні блоки' },
      { api: 'Vital(I)', slug: 'vital-i', title: 'Внутрішні блоки Vital Inverter NG' },
      { api: 'Veritas(I)', slug: 'veritas-i', title: 'Внутрішні блоки Veritas' },
      { api: 'Daytona(I)', slug: 'daytona-i', title: 'Внутрішні блоки Daytona' },
      { api: 'Supreme Continental(I)', slug: 'supreme-continental-i', title: 'Внутрішні блоки Supreme Continental' },
      { api: 'Cassette air conditioners(I)', slug: 'kasetni-i', title: 'Касетні внутрішні блоки' },
      { api: 'Consol(I)', slug: 'konsolni-i', title: 'Консольні внутрішні блоки' },
      { api: 'Duct air conditioners(I)', slug: 'kanalni-i', title: 'Канальні внутрішні блоки' },
    ],
  },
  {
    slug: 'teplovi-nasosy',
    noun: 'Тепловий насос',
    title: 'Теплові насоси',
    short: 'Теплові насоси',
    legacy: 'Heat_pumps',
    image: 'Heat-pumps',
    description: 'Теплові насоси повітря-вода Cooper&Hunter для опалення, охолодження та гарячої води: Unitherm, Easy Therm, Ecopower R290, Evipower, промислові моделі та насоси для басейнів.',
    // Розділ не з бекенду: моделі й ціни в src/data/heat-pumps.json (scripts/import-heat-pumps.mjs)
    local: 'heat-pumps',
    series: heatPumpSeries,
  },
  {
    slug: 'kanalni-kondytsionery',
    noun: 'Канальний кондиціонер',
    title: 'Канальні кондиціонери',
    short: 'Канальні',
    legacy: 'Duct_air_conditioners',
    image: 'duct',
    description: 'Канальні кондиціонери Cooper&Hunter: приховане встановлення за стелею, рівномірний розподіл повітря по кількох приміщеннях.',
    products: 'Duct air conditioners',
  },
  {
    slug: 'kasetni-kondytsionery',
    noun: 'Касетний кондиціонер',
    title: 'Касетні кондиціонери',
    short: 'Касетні',
    legacy: 'Cassette_air_conditioners',
    image: 'casset-conditioners',
    description: 'Касетні кондиціонери Cooper&Hunter для офісів, магазинів і ресторанів: монтаж у підвісну стелю, подача повітря в 4 сторони.',
    products: 'Cassette air conditioners',
  },
  {
    slug: 'pidlohovo-steli',
    noun: 'Підлогово-стельовий кондиціонер',
    title: 'Підлогово-стельові кондиціонери',
    short: 'Підлогово-стельові',
    legacy: 'Floor_to_ceiling',
    image: 'floorandceilings',
    description: 'Універсальні підлогово-стельові кондиціонери Cooper&Hunter для великих приміщень.',
    products: 'Floor-to-ceiling',
  },
  {
    slug: 'osushuvachi-povitria',
    noun: 'Осушувач повітря',
    title: 'Осушувачі повітря',
    short: 'Осушувачі',
    legacy: 'Air_dryers',
    image: 'airdryers',
    description: 'Побутові та професійні осушувачі повітря Cooper&Hunter: боротьба з вологою, пліснявою та конденсатом.',
    products: 'Air dryers',
  },
];

const TR = { а:'a',б:'b',в:'v',г:'h',ґ:'g',д:'d',е:'e',є:'ie',ж:'zh',з:'z',и:'y',і:'i',ї:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ь:'',ю:'iu',я:'ia',ы:'y',э:'e',ё:'e','\'':'','’':'' };
// Латинські двійники кириличних літер у кодах моделей (СН, ІС тощо).
const LOOKALIKE = { 'С':'C','Н':'H','І':'I','А':'A','В':'B','Е':'E','К':'K','М':'M','О':'O','Р':'P','Т':'T','Х':'X' };

/** URL-slug з назви моделі: транслітерація + латиниця. */
export function slugify(s) {
  return String(s)
    .replace(/([A-Z0-9-])([СНІАВЕКМОРТХ]+)|([СНІАВЕКМОРТХ]+)(?=[A-Z0-9-])/g, (m) => m.replace(/[СНІАВЕКМОРТХ]/g, (c) => LOOKALIKE[c]))
    .toLowerCase()
    .replace(/[а-яіїєґё'’]/g, (c) => TR[c] ?? '')
    .replace(/\(wi-fi\)|wi-fi/gi, ' wifi ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

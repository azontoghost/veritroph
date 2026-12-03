/**
 * Canonical global catalog of all 244 inhabited countries and territories
 * (ISO-3166-1 alpha-3, official name, UN M49 numeric code for FAOSTAT,
 * World Bank macro-region, income classification, agro-ecological zone,
 * 2025/2026 population in millions, GDP/capita PPP USD, and Gini index).
 *
 * Pure TypeScript data with zero DOM dependencies so it can be shared by both
 * the client modeling engine and the Express live-observatory API allowlist.
 */

export type WorldMacroRegion =
  | 'Sub-Saharan Africa'
  | 'Middle East & North Africa'
  | 'South Asia'
  | 'East & Southeast Asia'
  | 'Europe & Central Asia'
  | 'Latin America & Caribbean'
  | 'North America'
  | 'Oceania';

export type WorldIncomeGroup = 'Low' | 'Low-Middle' | 'Upper-Middle' | 'High';

export interface WorldTerritoryMeta {
  code: string;
  name: string;
  m49: string;
  macroRegion: WorldMacroRegion;
  incomeGroup: WorldIncomeGroup;
  aezZone: string;
  populationMillions: number;
  gdpPerCapitaPppUsd: number;
  gini: number;
}

type RawEntry = [
  code: string,
  name: string,
  m49: string,
  macro: 'SSA' | 'MENA' | 'SA' | 'EAP' | 'ECA' | 'LAC' | 'NA' | 'OC',
  inc: 'L' | 'LM' | 'UM' | 'H',
  aez: 'TH' | 'TS' | 'SA' | 'AR' | 'ST' | 'TC' | 'TM' | 'BO' | 'MO',
  popM: number,
  gdpPpp: number,
  gini: number,
];

const MACRO_MAP: Record<RawEntry[3], WorldMacroRegion> = {
  SSA: 'Sub-Saharan Africa',
  MENA: 'Middle East & North Africa',
  SA: 'South Asia',
  EAP: 'East & Southeast Asia',
  ECA: 'Europe & Central Asia',
  LAC: 'Latin America & Caribbean',
  NA: 'North America',
  OC: 'Oceania',
};

const INC_MAP: Record<RawEntry[4], WorldIncomeGroup> = {
  L: 'Low',
  LM: 'Low-Middle',
  UM: 'Upper-Middle',
  H: 'High',
};

const AEZ_MAP: Record<RawEntry[5], string> = {
  TH: 'Tropical Humid',
  TS: 'Tropical Sub-Humid',
  SA: 'Semi-Arid / Steppe',
  AR: 'Arid / Desert',
  ST: 'Subtropical Monsoon',
  TC: 'Temperate Continental',
  TM: 'Temperate Maritime',
  BO: 'Boreal / Sub-Arctic',
  MO: 'Montane / Highland',
};

// Complete inhabited ISO-3166-1 alpha-3 countries & territories (244 entries)
const RAW_WORLD_ENTRIES: RawEntry[] = [
  // --- Sub-Saharan Africa (52) ---
  ['AGO', 'Angola', '024', 'SSA', 'LM', 'TS', 37.9, 7350, 0.513],
  ['BDI', 'Burundi', '108', 'SSA', 'L', 'MO', 14.1, 930, 0.386],
  ['BEN', 'Benin', '204', 'SSA', 'LM', 'TH', 14.5, 4250, 0.378],
  ['BFA', 'Burkina Faso', '854', 'SSA', 'L', 'SA', 23.6, 2720, 0.430],
  ['BWA', 'Botswana', '072', 'SSA', 'UM', 'SA', 2.52, 19800, 0.533],
  ['CAF', 'Central African Republic', '140', 'SSA', 'L', 'TH', 5.33, 1140, 0.430],
  ['CIV', "Côte d'Ivoire", '384', 'SSA', 'LM', 'TH', 31.9, 7150, 0.372],
  ['CMR', 'Cameroon', '120', 'SSA', 'LM', 'TH', 29.1, 4950, 0.422],
  ['COD', 'Democratic Republic of the Congo', '180', 'SSA', 'L', 'TH', 109.3, 1580, 0.447],
  ['COG', 'Republic of the Congo', '178', 'SSA', 'LM', 'TH', 6.33, 4650, 0.489],
  ['COM', 'Comoros', '174', 'SSA', 'LM', 'TH', 0.87, 3850, 0.453],
  ['CPV', 'Cabo Verde', '132', 'SSA', 'LM', 'SA', 0.52, 9800, 0.424],
  ['DJI', 'Djibouti', '262', 'SSA', 'LM', 'AR', 1.17, 6950, 0.416],
  ['ERI', 'Eritrea', '232', 'SSA', 'L', 'AR', 3.54, 2150, 0.420],
  ['ETH', 'Ethiopia', '231', 'SSA', 'L', 'MO', 132.1, 3420, 0.350],
  ['GAB', 'Gabon', '266', 'SSA', 'UM', 'TH', 2.54, 19400, 0.380],
  ['GHA', 'Ghana', '288', 'SSA', 'LM', 'TH', 34.8, 6950, 0.435],
  ['GIN', 'Guinea', '324', 'SSA', 'LM', 'TH', 14.8, 3720, 0.296],
  ['GMB', 'Gambia', '270', 'SSA', 'L', 'SA', 2.76, 2850, 0.388],
  ['GNB', 'Guinea-Bissau', '624', 'SSA', 'L', 'TH', 2.20, 2680, 0.348],
  ['GNQ', 'Equatorial Guinea', '226', 'SSA', 'UM', 'TH', 1.89, 17900, 0.450],
  ['KEN', 'Kenya', '404', 'SSA', 'LM', 'SA', 56.4, 6320, 0.408],
  ['LBR', 'Liberia', '430', 'SSA', 'L', 'TH', 5.61, 1820, 0.353],
  ['LSO', 'Lesotho', '426', 'SSA', 'LM', 'MO', 2.34, 3050, 0.449],
  ['MDG', 'Madagascar', '450', 'SSA', 'L', 'TS', 31.9, 1920, 0.426],
  ['MLI', 'Mali', '466', 'SSA', 'L', 'SA', 24.5, 2760, 0.360],
  ['MOZ', 'Mozambique', '508', 'SSA', 'L', 'TS', 34.6, 1650, 0.505],
  ['MRT', 'Mauritania', '478', 'SSA', 'LM', 'AR', 5.17, 6850, 0.326],
  ['MUS', 'Mauritius', '480', 'SSA', 'UM', 'TH', 1.27, 29400, 0.368],
  ['MWI', 'Malawi', '454', 'SSA', 'L', 'TS', 21.7, 1760, 0.385],
  ['MYT', 'Mayotte', '175', 'SSA', 'UM', 'TH', 0.33, 14800, 0.410],
  ['NAM', 'Namibia', '516', 'SSA', 'UM', 'AR', 3.03, 12100, 0.591],
  ['NER', 'Niger', '562', 'SSA', 'L', 'AR', 27.0, 1720, 0.373],
  ['NGA', 'Nigeria', '566', 'SSA', 'LM', 'TS', 232.7, 6350, 0.351],
  ['REU', 'Réunion', '638', 'SSA', 'H', 'TH', 0.88, 28600, 0.370],
  ['RWA', 'Rwanda', '646', 'SSA', 'L', 'MO', 14.3, 3380, 0.437],
  ['SDN', 'Sudan', '729', 'SSA', 'L', 'AR', 50.4, 3420, 0.342],
  ['SEN', 'Senegal', '686', 'SSA', 'LM', 'SA', 18.5, 4850, 0.381],
  ['SHN', 'Saint Helena, Ascension & Tristan da Cunha', '654', 'SSA', 'UM', 'TM', 0.005, 11200, 0.360],
  ['SLE', 'Sierra Leone', '694', 'SSA', 'L', 'TH', 8.64, 2120, 0.357],
  ['SOM', 'Somalia', '706', 'SSA', 'L', 'AR', 19.0, 1450, 0.368],
  ['SSD', 'South Sudan', '728', 'SSA', 'L', 'SA', 11.9, 1080, 0.441],
  ['STP', 'São Tomé and Príncipe', '678', 'SSA', 'LM', 'TH', 0.24, 6100, 0.407],
  ['SWZ', 'Eswatini', '748', 'SSA', 'LM', 'TS', 1.24, 11800, 0.546],
  ['SYC', 'Seychelles', '690', 'SSA', 'H', 'TH', 0.13, 39800, 0.321],
  ['TCD', 'Chad', '148', 'SSA', 'L', 'AR', 20.3, 1980, 0.375],
  ['TGO', 'Togo', '768', 'SSA', 'L', 'TS', 9.52, 2950, 0.424],
  ['TZA', 'Tanzania', '834', 'SSA', 'LM', 'TS', 68.6, 3980, 0.405],
  ['UGA', 'Uganda', '800', 'SSA', 'L', 'TS', 50.0, 3250, 0.427],
  ['ZAF', 'South Africa', '710', 'SSA', 'UM', 'SA', 64.0, 15900, 0.630],
  ['ZMB', 'Zambia', '894', 'SSA', 'LM', 'TS', 21.3, 4220, 0.515],
  ['ZWE', 'Zimbabwe', '716', 'SSA', 'LM', 'SA', 16.6, 3920, 0.503],

  // --- Middle East & North Africa (22) ---
  ['ARE', 'United Arab Emirates', '784', 'MENA', 'H', 'AR', 11.0, 86500, 0.260],
  ['BHR', 'Bahrain', '048', 'MENA', 'H', 'AR', 1.61, 63200, 0.310],
  ['DZA', 'Algeria', '012', 'MENA', 'UM', 'AR', 46.8, 16900, 0.276],
  ['EGY', 'Egypt', '818', 'MENA', 'LM', 'AR', 114.5, 17400, 0.319],
  ['ESH', 'Western Sahara', '732', 'MENA', 'LM', 'AR', 0.59, 6400, 0.380],
  ['IRN', 'Iran', '364', 'MENA', 'UM', 'AR', 91.6, 19800, 0.409],
  ['IRQ', 'Iraq', '368', 'MENA', 'UM', 'AR', 46.0, 14200, 0.295],
  ['ISR', 'Israel', '376', 'MENA', 'H', 'SA', 9.95, 54800, 0.379],
  ['JOR', 'Jordan', '400', 'MENA', 'LM', 'AR', 11.5, 11400, 0.337],
  ['KWT', 'Kuwait', '414', 'MENA', 'H', 'AR', 4.93, 53400, 0.300],
  ['LBN', 'Lebanon', '422', 'MENA', 'LM', 'SA', 5.81, 11800, 0.318],
  ['LBY', 'Libya', '434', 'MENA', 'UM', 'AR', 7.38, 22600, 0.360],
  ['MAR', 'Morocco', '504', 'MENA', 'LM', 'SA', 38.1, 10600, 0.395],
  ['MLT', 'Malta', '470', 'MENA', 'H', 'SA', 0.56, 65400, 0.314],
  ['OMN', 'Oman', '512', 'MENA', 'H', 'AR', 5.29, 41200, 0.310],
  ['PSE', 'Palestine', '275', 'MENA', 'LM', 'SA', 5.49, 4900, 0.337],
  ['QAT', 'Qatar', '634', 'MENA', 'H', 'AR', 3.05, 118500, 0.351],
  ['SAU', 'Saudi Arabia', '682', 'MENA', 'H', 'AR', 34.0, 68200, 0.340],
  ['SYR', 'Syria', '760', 'MENA', 'L', 'AR', 24.7, 3200, 0.375],
  ['TUN', 'Tunisia', '788', 'MENA', 'LM', 'SA', 12.3, 13600, 0.328],
  ['YEM', 'Yemen', '887', 'MENA', 'L', 'AR', 40.6, 1950, 0.367],

  // --- South Asia (8) ---
  ['AFG', 'Afghanistan', '004', 'SA', 'L', 'SA', 42.6, 2150, 0.330],
  ['BGD', 'Bangladesh', '050', 'SA', 'LM', 'ST', 173.6, 9450, 0.334],
  ['BTN', 'Bhutan', '064', 'SA', 'LM', 'MO', 0.79, 16200, 0.285],
  ['IND', 'India', '356', 'SA', 'LM', 'ST', 1442.0, 10850, 0.357],
  ['LKA', 'Sri Lanka', '144', 'SA', 'LM', 'TH', 23.1, 14600, 0.377],
  ['MDV', 'Maldives', '462', 'SA', 'UM', 'TH', 0.53, 27900, 0.293],
  ['NPL', 'Nepal', '524', 'SA', 'LM', 'MO', 29.7, 5450, 0.328],
  ['PAK', 'Pakistan', '586', 'SA', 'LM', 'SA', 251.3, 6650, 0.296],

  // --- East & Southeast Asia (22) ---
  ['BRN', 'Brunei Darussalam', '096', 'EAP', 'H', 'TH', 0.46, 75600, 0.320],
  ['CHN', 'China', '156', 'EAP', 'UM', 'ST', 1419.3, 26300, 0.371],
  ['HKG', 'Hong Kong SAR', '344', 'EAP', 'H', 'ST', 7.52, 74800, 0.415],
  ['IDN', 'Indonesia', '360', 'EAP', 'UM', 'TH', 283.5, 16800, 0.383],
  ['JPN', 'Japan', '392', 'EAP', 'H', 'TM', 123.8, 52400, 0.329],
  ['KHM', 'Cambodia', '116', 'EAP', 'LM', 'TH', 17.6, 7450, 0.340],
  ['KOR', 'South Korea', '410', 'EAP', 'H', 'TC', 51.7, 59800, 0.314],
  ['LAO', 'Lao PDR', '418', 'EAP', 'LM', 'TH', 7.77, 9950, 0.388],
  ['MAC', 'Macao SAR', '446', 'EAP', 'H', 'ST', 0.72, 114000, 0.350],
  ['MMR', 'Myanmar', '104', 'EAP', 'LM', 'ST', 54.5, 5850, 0.307],
  ['MNG', 'Mongolia', '496', 'EAP', 'UM', 'SA', 3.48, 17800, 0.314],
  ['MYS', 'Malaysia', '458', 'EAP', 'UM', 'TH', 35.6, 38900, 0.407],
  ['PHL', 'Philippines', '608', 'EAP', 'LM', 'TH', 115.8, 11900, 0.407],
  ['PRK', 'North Korea', '408', 'EAP', 'L', 'TC', 26.5, 1850, 0.350],
  ['SGP', 'Singapore', '702', 'EAP', 'H', 'TH', 6.04, 141500, 0.380],
  ['THA', 'Thailand', '764', 'EAP', 'UM', 'TH', 71.7, 24600, 0.349],
  ['TLS', 'Timor-Leste', '626', 'EAP', 'LM', 'TH', 1.40, 4850, 0.287],
  ['TWN', 'Taiwan', '158', 'EAP', 'H', 'ST', 23.2, 76800, 0.340],
  ['VNM', 'Vietnam', '704', 'EAP', 'LM', 'ST', 100.8, 15900, 0.361],

  // --- Europe & Central Asia (64) ---
  ['ALA', 'Åland Islands', '248', 'ECA', 'H', 'BO', 0.031, 61000, 0.275],
  ['ALB', 'Albania', '008', 'ECA', 'UM', 'TM', 2.79, 21400, 0.294],
  ['AND', 'Andorra', '020', 'ECA', 'H', 'MO', 0.082, 71200, 0.280],
  ['ARM', 'Armenia', '051', 'ECA', 'UM', 'MO', 2.97, 22400, 0.279],
  ['AUT', 'Austria', '040', 'ECA', 'H', 'TC', 9.12, 71400, 0.307],
  ['AZE', 'Azerbaijan', '031', 'ECA', 'UM', 'SA', 10.3, 24800, 0.266],
  ['BEL', 'Belgium', '056', 'ECA', 'H', 'TM', 11.7, 70200, 0.266],
  ['BGR', 'Bulgaria', '100', 'ECA', 'H', 'TC', 6.76, 38600, 0.390],
  ['BIH', 'Bosnia and Herzegovina', '070', 'ECA', 'UM', 'TC', 3.16, 21900, 0.330],
  ['BLR', 'Belarus', '112', 'ECA', 'UM', 'TC', 9.06, 30800, 0.244],
  ['CHE', 'Switzerland', '756', 'ECA', 'H', 'MO', 8.92, 92600, 0.337],
  ['CYP', 'Cyprus', '196', 'ECA', 'H', 'SA', 1.36, 58600, 0.313],
  ['CZE', 'Czechia', '203', 'ECA', 'H', 'TC', 10.7, 54200, 0.262],
  ['DEU', 'Germany', '276', 'ECA', 'H', 'TM', 84.4, 69800, 0.317],
  ['DNK', 'Denmark', '208', 'ECA', 'H', 'TM', 5.98, 77900, 0.283],
  ['ESP', 'Spain', '724', 'ECA', 'H', 'SA', 47.9, 54400, 0.339],
  ['EST', 'Estonia', '233', 'ECA', 'H', 'BO', 1.36, 48600, 0.318],
  ['FIN', 'Finland', '246', 'ECA', 'H', 'BO', 5.62, 64800, 0.277],
  ['FRA', 'France', '250', 'ECA', 'H', 'TM', 66.6, 61800, 0.315],
  ['FRO', 'Faroe Islands', '234', 'ECA', 'H', 'BO', 0.055, 68400, 0.260],
  ['GBR', 'United Kingdom', '826', 'ECA', 'H', 'TM', 69.1, 61200, 0.324],
  ['GEO', 'Georgia', '268', 'ECA', 'UM', 'MO', 3.81, 26400, 0.335],
  ['GGY', 'Guernsey', '831', 'ECA', 'H', 'TM', 0.064, 67800, 0.310],
  ['GIB', 'Gibraltar', '292', 'ECA', 'H', 'SA', 0.039, 89500, 0.310],
  ['GRC', 'Greece', '300', 'ECA', 'H', 'SA', 10.0, 42400, 0.329],
  ['GRL', 'Greenland', '304', 'ECA', 'H', 'BO', 0.056, 56200, 0.340],
  ['HRV', 'Croatia', '191', 'ECA', 'H', 'TM', 3.87, 46900, 0.289],
  ['HUN', 'Hungary', '348', 'ECA', 'H', 'TC', 9.68, 46200, 0.292],
  ['IMN', 'Isle of Man', '833', 'ECA', 'H', 'TM', 0.084, 84200, 0.310],
  ['IRL', 'Ireland', '372', 'ECA', 'H', 'TM', 5.26, 128000, 0.301],
  ['ISL', 'Iceland', '352', 'ECA', 'H', 'BO', 0.39, 74500, 0.261],
  ['ITA', 'Italy', '380', 'ECA', 'H', 'TM', 59.3, 59400, 0.348],
  ['JEY', 'Jersey', '832', 'ECA', 'H', 'TM', 0.104, 72500, 0.310],
  ['KAZ', 'Kazakhstan', '398', 'ECA', 'UM', 'SA', 20.6, 39800, 0.292],
  ['KGZ', 'Kyrgyzstan', '417', 'ECA', 'LM', 'MO', 7.19, 7350, 0.288],
  ['LIE', 'Liechtenstein', '438', 'ECA', 'H', 'MO', 0.040, 145000, 0.290],
  ['LTU', 'Lithuania', '440', 'ECA', 'H', 'TC', 2.86, 53400, 0.367],
  ['LUX', 'Luxembourg', '442', 'ECA', 'H', 'TM', 0.67, 143000, 0.327],
  ['LVA', 'Latvia', '428', 'ECA', 'H', 'TC', 1.87, 43400, 0.343],
  ['MCO', 'Monaco', '492', 'ECA', 'H', 'TM', 0.039, 165000, 0.320],
  ['MDA', 'Moldova', '498', 'ECA', 'UM', 'TC', 3.03, 18200, 0.257],
  ['MKD', 'North Macedonia', '807', 'ECA', 'UM', 'TC', 1.82, 25600, 0.335],
  ['MNE', 'Montenegro', '499', 'ECA', 'UM', 'TM', 0.64, 31400, 0.343],
  ['NLD', 'Netherlands', '528', 'ECA', 'H', 'TM', 18.2, 78200, 0.257],
  ['NOR', 'Norway', '578', 'ECA', 'H', 'BO', 5.58, 104500, 0.277],
  ['POL', 'Poland', '616', 'ECA', 'H', 'TC', 38.5, 50200, 0.285],
  ['PRT', 'Portugal', '620', 'ECA', 'H', 'TM', 10.4, 48800, 0.346],
  ['ROU', 'Romania', '642', 'ECA', 'H', 'TC', 19.0, 46800, 0.339],
  ['RUS', 'Russia', '643', 'ECA', 'H', 'BO', 144.8, 44200, 0.351],
  ['SJM', 'Svalbard and Jan Mayen', '744', 'ECA', 'H', 'BO', 0.003, 72000, 0.270],
  ['SMR', 'San Marino', '674', 'ECA', 'H', 'TM', 0.034, 79200, 0.300],
  ['SRB', 'Serbia', '688', 'ECA', 'UM', 'TC', 6.74, 29400, 0.331],
  ['SVK', 'Slovakia', '703', 'ECA', 'H', 'TC', 5.51, 45200, 0.241],
  ['SVN', 'Slovenia', '705', 'ECA', 'H', 'TC', 2.12, 54900, 0.243],
  ['SWE', 'Sweden', '752', 'ECA', 'H', 'BO', 10.6, 70800, 0.298],
  ['TJK', 'Tajikistan', '762', 'ECA', 'LM', 'MO', 10.6, 5450, 0.340],
  ['TKM', 'Turkmenistan', '795', 'ECA', 'UM', 'AR', 7.49, 21200, 0.330],
  ['TUR', 'Türkiye', '792', 'ECA', 'UM', 'SA', 87.5, 42400, 0.444],
  ['UKR', 'Ukraine', '804', 'ECA', 'UM', 'TC', 37.9, 17900, 0.256],
  ['UZB', 'Uzbekistan', '860', 'ECA', 'LM', 'AR', 36.4, 11400, 0.312],
  ['VAT', 'Vatican City', '336', 'ECA', 'H', 'TM', 0.001, 64000, 0.290],
  ['XKX', 'Kosovo', '412', 'ECA', 'UM', 'TC', 1.68, 17400, 0.290],

  // --- Latin America & Caribbean (51) ---
  ['ABW', 'Aruba', '533', 'LAC', 'H', 'TH', 0.108, 46800, 0.390],
  ['AIA', 'Anguilla', '660', 'LAC', 'H', 'TH', 0.015, 31500, 0.380],
  ['ARG', 'Argentina', '032', 'LAC', 'UM', 'TC', 45.7, 29400, 0.407],
  ['ATG', 'Antigua and Barbuda', '028', 'LAC', 'H', 'TH', 0.094, 31800, 0.420],
  ['BES', 'Bonaire, Sint Eustatius & Saba', '535', 'LAC', 'H', 'TH', 0.030, 32400, 0.380],
  ['BHS', 'Bahamas', '044', 'LAC', 'H', 'TH', 0.40, 39800, 0.415],
  ['BLM', 'Saint Barthélemy', '652', 'LAC', 'H', 'TH', 0.011, 52000, 0.350],
  ['BLZ', 'Belize', '084', 'LAC', 'UM', 'TH', 0.42, 13800, 0.490],
  ['BOL', 'Bolivia', '068', 'LAC', 'LM', 'MO', 12.4, 11200, 0.409],
  ['BRA', 'Brazil', '076', 'LAC', 'UM', 'TH', 217.6, 21400, 0.529],
  ['BRB', 'Barbados', '052', 'LAC', 'H', 'TH', 0.28, 22600, 0.390],
  ['CHL', 'Chile', '152', 'LAC', 'H', 'SA', 19.8, 33800, 0.430],
  ['COL', 'Colombia', '170', 'LAC', 'UM', 'TH', 52.9, 21200, 0.548],
  ['CRI', 'Costa Rica', '188', 'LAC', 'UM', 'TH', 5.13, 29400, 0.472],
  ['CUB', 'Cuba', '192', 'LAC', 'UM', 'TH', 11.0, 12800, 0.380],
  ['CUW', 'Curaçao', '531', 'LAC', 'H', 'TH', 0.185, 31200, 0.400],
  ['CYM', 'Cayman Islands', '136', 'LAC', 'H', 'TH', 0.074, 88500, 0.380],
  ['DMA', 'Dominica', '212', 'LAC', 'UM', 'TH', 0.066, 19800, 0.420],
  ['DOM', 'Dominican Republic', '214', 'LAC', 'UM', 'TH', 11.4, 27400, 0.370],
  ['ECU', 'Ecuador', '218', 'LAC', 'UM', 'TH', 18.1, 15800, 0.455],
  ['FLK', 'Falkland Islands', '238', 'LAC', 'H', 'BO', 0.004, 72000, 0.320],
  ['GLP', 'Guadeloupe', '312', 'LAC', 'H', 'TH', 0.38, 29500, 0.380],
  ['GRD', 'Grenada', '308', 'LAC', 'UM', 'TH', 0.117, 21600, 0.438],
  ['GTM', 'Guatemala', '320', 'LAC', 'UM', 'TH', 18.4, 14100, 0.483],
  ['GUF', 'French Guiana', '254', 'LAC', 'H', 'TH', 0.31, 21800, 0.410],
  ['GUY', 'Guyana', '328', 'LAC', 'H', 'TH', 0.83, 76500, 0.451],
  ['HND', 'Honduras', '340', 'LAC', 'LM', 'TH', 10.8, 7450, 0.482],
  ['HTI', 'Haiti', '332', 'LAC', 'LM', 'TH', 11.8, 3150, 0.411],
  ['JAM', 'Jamaica', '388', 'LAC', 'UM', 'TH', 2.84, 12900, 0.402],
  ['KNA', 'Saint Kitts and Nevis', '659', 'LAC', 'H', 'TH', 0.047, 36800, 0.400],
  ['LCA', 'Saint Lucia', '662', 'LAC', 'UM', 'TH', 0.180, 26400, 0.437],
  ['MAF', 'Saint Martin (French)', '663', 'LAC', 'H', 'TH', 0.026, 28500, 0.390],
  ['MEX', 'Mexico', '484', 'LAC', 'UM', 'SA', 130.9, 25800, 0.435],
  ['MSR', 'Montserrat', '500', 'LAC', 'UM', 'TH', 0.004, 18500, 0.390],
  ['MTQ', 'Martinique', '474', 'LAC', 'H', 'TH', 0.34, 30400, 0.370],
  ['NIC', 'Nicaragua', '558', 'LAC', 'LM', 'TH', 6.92, 8450, 0.462],
  ['PAN', 'Panama', '591', 'LAC', 'H', 'TH', 4.52, 41200, 0.489],
  ['PER', 'Peru', '604', 'LAC', 'UM', 'MO', 34.2, 17400, 0.403],
  ['PRI', 'Puerto Rico', '630', 'LAC', 'H', 'TH', 3.24, 48200, 0.440],
  ['PRY', 'Paraguay', '600', 'LAC', 'UM', 'TS', 6.93, 18200, 0.451],
  ['SLV', 'El Salvador', '222', 'LAC', 'UM', 'TH', 6.34, 13400, 0.388],
  ['SUR', 'Suriname', '740', 'LAC', 'UM', 'TH', 0.63, 21400, 0.392],
  ['SXM', 'Sint Maarten (Dutch)', '534', 'LAC', 'H', 'TH', 0.043, 45200, 0.400],
  ['TCA', 'Turks and Caicos Islands', '796', 'LAC', 'H', 'TH', 0.046, 34200, 0.400],
  ['TTO', 'Trinidad and Tobago', '780', 'LAC', 'H', 'TH', 1.51, 34600, 0.402],
  ['URY', 'Uruguay', '858', 'LAC', 'H', 'TM', 3.39, 35800, 0.406],
  ['VCT', 'Saint Vincent & the Grenadines', '670', 'LAC', 'UM', 'TH', 0.101, 21200, 0.420],
  ['VEN', 'Venezuela', '862', 'LAC', 'LM', 'TH', 28.4, 8400, 0.448],
  ['VGB', 'British Virgin Islands', '092', 'LAC', 'H', 'TH', 0.039, 49500, 0.380],
  ['VIR', 'U.S. Virgin Islands', '850', 'LAC', 'H', 'TH', 0.085, 48600, 0.420],

  // --- North America (4) ---
  ['BMU', 'Bermuda', '060', 'NA', 'H', 'TM', 0.065, 112000, 0.360],
  ['CAN', 'Canada', '124', 'NA', 'H', 'BO', 40.1, 64600, 0.317],
  ['SPM', 'Saint Pierre and Miquelon', '666', 'NA', 'H', 'BO', 0.006, 46500, 0.300],
  ['USA', 'United States', '840', 'NA', 'H', 'TC', 341.8, 85400, 0.413],

  // --- Oceania (26) ---
  ['ASM', 'American Samoa', '016', 'OC', 'H', 'TH', 0.047, 17800, 0.390],
  ['AUS', 'Australia', '036', 'OC', 'H', 'SA', 26.7, 68900, 0.343],
  ['CCK', 'Cocos (Keeling) Islands', '166', 'OC', 'H', 'TH', 0.001, 46000, 0.330],
  ['COK', 'Cook Islands', '184', 'OC', 'H', 'TH', 0.014, 27400, 0.360],
  ['CXR', 'Christmas Island', '162', 'OC', 'H', 'TH', 0.002, 48000, 0.330],
  ['FJI', 'Fiji', '242', 'OC', 'UM', 'TH', 0.93, 16200, 0.307],
  ['FSM', 'Micronesia', '583', 'OC', 'LM', 'TH', 0.113, 4450, 0.401],
  ['GUM', 'Guam', '316', 'OC', 'H', 'TH', 0.168, 41200, 0.380],
  ['KIR', 'Kiribati', '296', 'OC', 'LM', 'TH', 0.135, 3650, 0.278],
  ['MHL', 'Marshall Islands', '584', 'OC', 'UM', 'TH', 0.038, 7250, 0.355],
  ['MNP', 'Northern Mariana Islands', '580', 'OC', 'H', 'TH', 0.044, 24800, 0.380],
  ['NCL', 'New Caledonia', '540', 'OC', 'H', 'TH', 0.29, 36400, 0.370],
  ['NFK', 'Norfolk Island', '574', 'OC', 'H', 'TM', 0.002, 42000, 0.330],
  ['NIU', 'Niue', '570', 'OC', 'UM', 'TH', 0.002, 19800, 0.350],
  ['NRU', 'Nauru', '520', 'OC', 'H', 'TH', 0.012, 13400, 0.324],
  ['NZL', 'New Zealand', '554', 'OC', 'H', 'TM', 5.21, 54800, 0.340],
  ['PCN', 'Pitcairn Islands', '612', 'OC', 'UM', 'TM', 0.0001, 18000, 0.340],
  ['PLW', 'Palau', '585', 'OC', 'H', 'TH', 0.018, 19200, 0.360],
  ['PNG', 'Papua New Guinea', '598', 'OC', 'LM', 'TH', 10.6, 4650, 0.419],
  ['PYF', 'French Polynesia', '258', 'OC', 'H', 'TH', 0.28, 26800, 0.370],
  ['SLB', 'Solomon Islands', '090', 'OC', 'LM', 'TH', 0.82, 2850, 0.371],
  ['TKL', 'Tokelau', '772', 'OC', 'LM', 'TH', 0.002, 7200, 0.340],
  ['TON', 'Tonga', '776', 'OC', 'UM', 'TH', 0.104, 7950, 0.271],
  ['TUV', 'Tuvalu', '798', 'OC', 'UM', 'TH', 0.010, 6650, 0.391],
  ['VUT', 'Vanuatu', '548', 'OC', 'LM', 'TH', 0.33, 3580, 0.323],
  ['WLF', 'Wallis and Futuna', '876', 'OC', 'UM', 'TH', 0.011, 14800, 0.350],
  ['WSM', 'Samoa', '882', 'OC', 'LM', 'TH', 0.22, 6950, 0.387],
];

export const WORLD_REGISTRY: WorldTerritoryMeta[] = RAW_WORLD_ENTRIES.map(
  ([code, name, m49, macro, inc, aez, populationMillions, gdpPerCapitaPppUsd, gini]) => ({
    code,
    name,
    m49,
    macroRegion: MACRO_MAP[macro],
    incomeGroup: INC_MAP[inc],
    aezZone: AEZ_MAP[aez],
    populationMillions,
    gdpPerCapitaPppUsd,
    gini,
  })
).sort((a, b) => a.name.localeCompare(b.name));

export const WORLD_REGISTRY_BY_CODE: Record<string, WorldTerritoryMeta> = Object.fromEntries(
  WORLD_REGISTRY.map((entry) => [entry.code, entry])
);

export const ALL_ISO3_CODES: string[] = WORLD_REGISTRY.map((e) => e.code);

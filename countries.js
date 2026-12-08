// Countries for the settings page and for working out which country a job is in.
// [name, ISO code, other names...]. Short all-caps names (US, UK, UAE) only match in capitals.
// Loaded by background.js (importScripts), options.html and test/form.html.

var COUNTRIES = [
  ['Afghanistan', 'AF'], ['Albania', 'AL'], ['Algeria', 'DZ'], ['Andorra', 'AD'], ['Angola', 'AO'],
  ['Antigua and Barbuda', 'AG'], ['Argentina', 'AR'], ['Armenia', 'AM'], ['Australia', 'AU'],
  ['Austria', 'AT', 'Österreich'], ['Azerbaijan', 'AZ'], ['Bahamas', 'BS'], ['Bahrain', 'BH'],
  ['Bangladesh', 'BD'], ['Barbados', 'BB'], ['Belarus', 'BY'], ['Belgium', 'BE', 'Belgique', 'België'],
  ['Belize', 'BZ'], ['Benin', 'BJ'], ['Bhutan', 'BT'], ['Bolivia', 'BO'], ['Bosnia and Herzegovina', 'BA'],
  ['Botswana', 'BW'], ['Brazil', 'BR', 'Brasil'], ['Brunei', 'BN'], ['Bulgaria', 'BG'], ['Burkina Faso', 'BF'],
  ['Burundi', 'BI'], ['Cambodia', 'KH'], ['Cameroon', 'CM'], ['Canada', 'CA'], ['Cape Verde', 'CV', 'Cabo Verde'],
  ['Central African Republic', 'CF'], ['Chad', 'TD'], ['Chile', 'CL'], ['China', 'CN'], ['Colombia', 'CO'],
  ['Comoros', 'KM'], ['Republic of the Congo', 'CG', 'Congo'], ['Democratic Republic of the Congo', 'CD', 'DR Congo', 'DRC'],
  ['Costa Rica', 'CR'], ["Côte d'Ivoire", 'CI', 'Ivory Coast'], ['Croatia', 'HR'], ['Cuba', 'CU'], ['Cyprus', 'CY'],
  ['Czech Republic', 'CZ', 'Czechia'], ['Denmark', 'DK', 'Danmark'], ['Djibouti', 'DJ'], ['Dominica', 'DM'],
  ['Dominican Republic', 'DO'], ['Ecuador', 'EC'], ['Egypt', 'EG'], ['El Salvador', 'SV'], ['Equatorial Guinea', 'GQ'],
  ['Eritrea', 'ER'], ['Estonia', 'EE'], ['Eswatini', 'SZ', 'Swaziland'], ['Ethiopia', 'ET'], ['Fiji', 'FJ'],
  ['Finland', 'FI', 'Suomi'], ['France', 'FR'], ['Gabon', 'GA'], ['Gambia', 'GM'], ['Georgia', 'GE'],
  ['Germany', 'DE', 'Deutschland'], ['Ghana', 'GH'], ['Greece', 'GR'], ['Grenada', 'GD'], ['Guatemala', 'GT'],
  ['Guinea', 'GN'], ['Guinea-Bissau', 'GW'], ['Guyana', 'GY'], ['Haiti', 'HT'], ['Honduras', 'HN'],
  ['Hong Kong', 'HK'], ['Hungary', 'HU'], ['Iceland', 'IS'], ['India', 'IN'], ['Indonesia', 'ID'], ['Iran', 'IR'],
  ['Iraq', 'IQ'], ['Ireland', 'IE', 'Republic of Ireland'], ['Israel', 'IL'], ['Italy', 'IT', 'Italia'],
  ['Jamaica', 'JM'], ['Japan', 'JP'], ['Jordan', 'JO'], ['Kazakhstan', 'KZ'], ['Kenya', 'KE'], ['Kiribati', 'KI'],
  ['Kosovo', 'XK'], ['Kuwait', 'KW'], ['Kyrgyzstan', 'KG'], ['Laos', 'LA'], ['Latvia', 'LV'], ['Lebanon', 'LB'],
  ['Lesotho', 'LS'], ['Liberia', 'LR'], ['Libya', 'LY'], ['Liechtenstein', 'LI'], ['Lithuania', 'LT'],
  ['Luxembourg', 'LU'], ['Macau', 'MO', 'Macao'], ['Madagascar', 'MG'], ['Malawi', 'MW'], ['Malaysia', 'MY'],
  ['Maldives', 'MV'], ['Mali', 'ML'], ['Malta', 'MT'], ['Marshall Islands', 'MH'], ['Mauritania', 'MR'],
  ['Mauritius', 'MU'], ['Mexico', 'MX', 'México'], ['Micronesia', 'FM'], ['Moldova', 'MD'], ['Monaco', 'MC'],
  ['Mongolia', 'MN'], ['Montenegro', 'ME'], ['Morocco', 'MA'], ['Mozambique', 'MZ'], ['Myanmar', 'MM', 'Burma'],
  ['Namibia', 'NA'], ['Nauru', 'NR'], ['Nepal', 'NP'], ['Netherlands', 'NL', 'The Netherlands', 'Holland', 'Nederland', 'Niederlande'],
  ['New Zealand', 'NZ'], ['Nicaragua', 'NI'], ['Niger', 'NE'], ['Nigeria', 'NG'], ['North Korea', 'KP'],
  ['North Macedonia', 'MK', 'Macedonia'], ['Norway', 'NO', 'Norge'], ['Oman', 'OM'], ['Pakistan', 'PK'], ['Palau', 'PW'],
  ['Palestine', 'PS'], ['Panama', 'PA'], ['Papua New Guinea', 'PG'], ['Paraguay', 'PY'], ['Peru', 'PE'],
  ['Philippines', 'PH'], ['Poland', 'PL', 'Polska'], ['Portugal', 'PT'], ['Qatar', 'QA'], ['Romania', 'RO'],
  ['Russia', 'RU', 'Russian Federation'], ['Rwanda', 'RW'], ['Saint Kitts and Nevis', 'KN'], ['Saint Lucia', 'LC'],
  ['Saint Vincent and the Grenadines', 'VC'], ['Samoa', 'WS'], ['San Marino', 'SM'], ['Sao Tome and Principe', 'ST'],
  ['Saudi Arabia', 'SA', 'KSA'], ['Senegal', 'SN'], ['Serbia', 'RS'], ['Seychelles', 'SC'], ['Sierra Leone', 'SL'],
  ['Singapore', 'SG'], ['Slovakia', 'SK'], ['Slovenia', 'SI'], ['Solomon Islands', 'SB'], ['Somalia', 'SO'],
  ['South Africa', 'ZA'], ['South Korea', 'KR', 'Korea', 'Republic of Korea'], ['South Sudan', 'SS'],
  ['Spain', 'ES', 'España'], ['Sri Lanka', 'LK'], ['Sudan', 'SD'], ['Suriname', 'SR'], ['Sweden', 'SE', 'Sverige'],
  ['Switzerland', 'CH', 'Schweiz', 'Suisse'], ['Syria', 'SY'], ['Taiwan', 'TW'], ['Tajikistan', 'TJ'], ['Tanzania', 'TZ'],
  ['Thailand', 'TH'], ['Timor-Leste', 'TL', 'East Timor'], ['Togo', 'TG'], ['Tonga', 'TO'], ['Trinidad and Tobago', 'TT'],
  ['Tunisia', 'TN'], ['Turkey', 'TR', 'Türkiye'], ['Turkmenistan', 'TM'], ['Tuvalu', 'TV'], ['Uganda', 'UG'],
  ['Ukraine', 'UA'], ['United Arab Emirates', 'AE', 'UAE', 'U.A.E.'],
  ['United Kingdom', 'GB', 'UK', 'U.K.', 'Great Britain', 'Britain', 'England', 'Scotland', 'Northern Ireland'],
  ['United States', 'US', 'USA', 'U.S.', 'U.S.A.', 'United States of America'], ['Uruguay', 'UY'], ['Uzbekistan', 'UZ'],
  ['Vanuatu', 'VU'], ['Vatican City', 'VA'], ['Venezuela', 'VE'], ['Vietnam', 'VN', 'Viet Nam'], ['Yemen', 'YE'],
  ['Zambia', 'ZM'], ['Zimbabwe', 'ZW'],
];

// Ticking "European Union" on the settings page covers every one of these.
var EU_MEMBERS = [
  'Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic', 'Denmark', 'Estonia', 'Finland',
  'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta',
  'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden',
];

// Cities that often stand alone in a job's location ("Berlin", "Remote - London"). City -> ISO code.
var CITIES = {
  Amsterdam: 'NL', Rotterdam: 'NL', Utrecht: 'NL', 'The Hague': 'NL', 'Den Haag': 'NL', Eindhoven: 'NL', Leiden: 'NL', Delft: 'NL', Groningen: 'NL',
  Berlin: 'DE', Munich: 'DE', 'München': 'DE', Hamburg: 'DE', 'Frankfurt': 'DE', Cologne: 'DE', 'Köln': 'DE', Stuttgart: 'DE',
  'Düsseldorf': 'DE', Dusseldorf: 'DE', Leipzig: 'DE', Dresden: 'DE', Karlsruhe: 'DE', Hanover: 'DE', Hannover: 'DE', Nuremberg: 'DE', 'Nürnberg': 'DE',
  London: 'GB', Manchester: 'GB', Edinburgh: 'GB', Cambridge: 'GB', Oxford: 'GB', Bristol: 'GB', Leeds: 'GB', Glasgow: 'GB', Belfast: 'GB',
  Dublin: 'IE', Cork: 'IE', Paris: 'FR', Lyon: 'FR', Toulouse: 'FR', Madrid: 'ES', Barcelona: 'ES', Valencia: 'ES',
  Lisbon: 'PT', Lisboa: 'PT', Porto: 'PT', Milan: 'IT', Milano: 'IT', Rome: 'IT', Turin: 'IT',
  Zurich: 'CH', 'Zürich': 'CH', Geneva: 'CH', Basel: 'CH', Lausanne: 'CH', Vienna: 'AT', Wien: 'AT', Graz: 'AT',
  Brussels: 'BE', Antwerp: 'BE', Ghent: 'BE', Copenhagen: 'DK', Aarhus: 'DK', Stockholm: 'SE', Gothenburg: 'SE', Malmö: 'SE',
  Oslo: 'NO', Helsinki: 'FI', Espoo: 'FI', Warsaw: 'PL', Warszawa: 'PL', Krakow: 'PL', 'Kraków': 'PL', Wroclaw: 'PL', 'Wrocław': 'PL',
  Gdansk: 'PL', 'Gdańsk': 'PL', Poznan: 'PL', 'Poznań': 'PL', Prague: 'CZ', Brno: 'CZ', Budapest: 'HU', Bucharest: 'RO', Cluj: 'RO',
  Sofia: 'BG', Athens: 'GR', Tallinn: 'EE', Riga: 'LV', Vilnius: 'LT', Ljubljana: 'SI', Zagreb: 'HR', Bratislava: 'SK', Valletta: 'MT',
  'New York': 'US', NYC: 'US', 'San Francisco': 'US', 'Bay Area': 'US', Seattle: 'US', Austin: 'US', Boston: 'US', Chicago: 'US',
  'Los Angeles': 'US', Denver: 'US', 'Mountain View': 'US', 'Palo Alto': 'US', 'San Jose': 'US', Atlanta: 'US', 'Washington, DC': 'US',
  Toronto: 'CA', Vancouver: 'CA', Montreal: 'CA', Ottawa: 'CA', Calgary: 'CA',
  Bangalore: 'IN', Bengaluru: 'IN', Mumbai: 'IN', Delhi: 'IN', 'New Delhi': 'IN', Gurgaon: 'IN', Gurugram: 'IN', Noida: 'IN',
  Hyderabad: 'IN', Pune: 'IN', Chennai: 'IN', Kolkata: 'IN', Ahmedabad: 'IN',
  Dubai: 'AE', 'Abu Dhabi': 'AE', Riyadh: 'SA', Doha: 'QA', 'Tel Aviv': 'IL', Sydney: 'AU', Melbourne: 'AU', Brisbane: 'AU',
  Auckland: 'NZ', Tokyo: 'JP', Seoul: 'KR', Shanghai: 'CN', Beijing: 'CN', Shenzhen: 'CN', 'Kuala Lumpur': 'MY', Jakarta: 'ID',
  Manila: 'PH', Bangkok: 'TH', 'Ho Chi Minh City': 'VN', Hanoi: 'VN', 'São Paulo': 'BR', 'Sao Paulo': 'BR', 'Mexico City': 'MX',
  'Buenos Aires': 'AR', Nairobi: 'KE', Lagos: 'NG', 'Cape Town': 'ZA', Johannesburg: 'ZA', Cairo: 'EG', Istanbul: 'TR', Kyiv: 'UA',
};

// [code, symbol written before the amount, name]. A symbol equal to the code is written "PLN 25,600".
var CURRENCIES = [
  ['EUR', '€', 'Euro'], ['USD', '$', 'US dollar'], ['GBP', '£', 'British pound'], ['INR', '₹', 'Indian rupee'],
  ['CHF', 'CHF', 'Swiss franc'], ['PLN', 'PLN', 'Polish złoty'], ['SEK', 'SEK', 'Swedish krona'], ['DKK', 'DKK', 'Danish krone'],
  ['NOK', 'NOK', 'Norwegian krone'], ['CZK', 'CZK', 'Czech koruna'], ['HUF', 'HUF', 'Hungarian forint'], ['RON', 'RON', 'Romanian leu'],
  ['CAD', 'CAD', 'Canadian dollar'], ['AUD', 'AUD', 'Australian dollar'], ['NZD', 'NZD', 'New Zealand dollar'],
  ['SGD', 'SGD', 'Singapore dollar'], ['AED', 'AED', 'UAE dirham'], ['SAR', 'SAR', 'Saudi riyal'], ['QAR', 'QAR', 'Qatari riyal'],
  ['JPY', '¥', 'Japanese yen'], ['CNY', 'CNY', 'Chinese yuan'], ['HKD', 'HKD', 'Hong Kong dollar'], ['KRW', 'KRW', 'South Korean won'],
  ['ILS', 'ILS', 'Israeli shekel'], ['TRY', 'TRY', 'Turkish lira'], ['BRL', 'BRL', 'Brazilian real'], ['MXN', 'MXN', 'Mexican peso'],
  ['ZAR', 'ZAR', 'South African rand'], ['MYR', 'MYR', 'Malaysian ringgit'], ['PHP', 'PHP', 'Philippine peso'],
];

// Picked for you when you choose a country on the settings page; you can change it.
var COUNTRY_CURRENCY = {
  Austria: 'EUR', Belgium: 'EUR', Bulgaria: 'EUR', Croatia: 'EUR', Cyprus: 'EUR', Estonia: 'EUR', Finland: 'EUR', France: 'EUR',
  Germany: 'EUR', Greece: 'EUR', Ireland: 'EUR', Italy: 'EUR', Latvia: 'EUR', Lithuania: 'EUR', Luxembourg: 'EUR', Malta: 'EUR',
  Netherlands: 'EUR', Portugal: 'EUR', Slovakia: 'EUR', Slovenia: 'EUR', Spain: 'EUR',
  'United States': 'USD', 'United Kingdom': 'GBP', India: 'INR', Switzerland: 'CHF', Poland: 'PLN', Sweden: 'SEK',
  Denmark: 'DKK', Norway: 'NOK', 'Czech Republic': 'CZK', Hungary: 'HUF', Romania: 'RON', Canada: 'CAD', Australia: 'AUD',
  'New Zealand': 'NZD', Singapore: 'SGD', 'United Arab Emirates': 'AED', 'Saudi Arabia': 'SAR', Qatar: 'QAR', Japan: 'JPY',
  China: 'CNY', 'Hong Kong': 'HKD', 'South Korea': 'KRW', Israel: 'ILS', Turkey: 'TRY', Brazil: 'BRL', Mexico: 'MXN',
  'South Africa': 'ZAR', Malaysia: 'MYR', Philippines: 'PHP',
};

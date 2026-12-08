// Your answers. Leave this file blank: fill them in on the extension's settings page
// (right-click the toolbar icon, then Options). What you save there stays in this browser.
// Loaded by background.js (importScripts), options.html and test/form.html.

var DEFAULT_PROFILE = {
  firstName: '',
  lastName: '',
  fullName: '',
  preferredName: '',
  salutation: '',
  gender: '',
  dob: '', // YYYY-MM-DD
  email: '',
  phone: '',
  dialCode: '',
  city: '',
  cityAliases: '',
  location: '', // left blank: built from city and country
  country: '',
  nationality: '',
  linkedin: '',
  portfolio: '',
  github: '',
  currentCompany: '',
  currentTitle: '',
  noticePeriod: '',
  startDate: '',
  heardAbout: '',
  pronouns: '',
  noSponsorCountries: '', // comma-separated, e.g. 'India, European Union'
  sponsorshipNow: '',
  relocate: '',
};

// [key, label] is a text box; [key, label, options] is a dropdown.
var PROFILE_FIELDS = [
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['fullName', 'Full name'],
  ['preferredName', 'Preferred name'],
  ['salutation', 'Salutation, e.g. Mr. or Ms. (Mr. also picks "Herr" on German forms, Ms. picks "Frau")'],
  ['gender', 'Gender, e.g. Male or Female (also picks Man/Woman, männlich/weiblich). Leave blank to answer yourself'],
  ['dob', 'Date of birth'],
  ['email', 'Email'],
  ['phone', 'Phone, without country code'],
  ['dialCode', 'Phone country code, e.g. +31'],
  ['country', 'Country you live in now', 'country'],
  ['city', 'City you are based in now, e.g. Amsterdam'],
  ['cityAliases', 'Other spellings of your city, comma-separated (optional)'],
  ['nationality', 'Nationality, e.g. Dutch'],
  ['linkedin', 'LinkedIn URL'],
  ['portfolio', 'Portfolio or personal website'],
  ['github', 'GitHub URL (optional)'],
  ['currentCompany', 'Current company'],
  ['currentTitle', 'Current job title'],
  ['noticePeriod', 'Notice period, e.g. 1 month, 2 weeks, Immediately'],
  ['startDate', 'Earliest start, e.g. 1 month from an offer'],
  ['heardAbout', 'How did you hear about us, e.g. LinkedIn'],
  ['pronouns', 'Pronouns, e.g. she/her (optional)'],
  ['noSponsorCountries', 'In which countries will you NOT need visa sponsorship? Tick the ones where you are a citizen or permanent resident (EU citizens: tick European Union too). A job in any other country is answered as needing sponsorship.', 'countries'],
  ['sponsorshipNow', 'Do you need visa sponsorship right now, in the country you live in? Choose No if you hold a temporary permit there, such as a post-study work visa. Questions about "now or in the future" are still answered Yes.', ['', 'Yes', 'No']],
  ['relocate', 'Are you willing to relocate?', ['', 'Yes', 'No']],
];

// Salary per country, e.g. { country: 'Germany', currency: 'EUR', amount: '70,000' }. Set them on
// the settings page. A row with no country is used for any country without its own row.
var DEFAULT_SALARIES = [];

// Shown on the settings page next to the CV picker.
var CV_HINT = 'Pick your CV as a PDF.';
// [pattern, message] for a CV file name that must never be attached, or null.
var CV_BLOCK = null;

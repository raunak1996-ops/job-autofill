# Job Autofill

A Chrome extension that fills your details into job application forms in one click.
It never submits anything: you read the form through and press Submit yourself.

Your details and CV stay in your own browser (`chrome.storage.local`). Nothing is sent anywhere.

## Install

1. Get the code, either way:
   - **With git:** `git clone https://github.com/raunak1996-ops/job-autofill.git`
   - **Without git:** click the green **Code** button on this page, then **Download ZIP**, and unzip it.
     Keep the folder somewhere permanent, for example `Documents/job-autofill`.
2. Open `chrome://extensions` in Chrome (Edge and Brave work too).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `job-autofill` folder.
5. Click the puzzle-piece icon in the toolbar and pin **Job Autofill**.

## Add your details (once)

Right-click the **Job Autofill** icon and choose **Options**.

- Fill in your answers: name, email, phone and country code, the country and city you live in now,
  LinkedIn, current job, notice period and so on.
- **Visa:** tick the countries where you will never need sponsorship (where you are a citizen or
  permanent resident; EU citizens also tick European Union). Then say whether you need sponsorship
  *right now* in the country you live in. Choose No if you are there on a temporary permit, such as a
  post-study work visa.
- **Relocation:** Yes or No.
- Pick your CV (a PDF). It is attached to résumé upload boxes.
- **Salary:** add one row per country: country, currency, amount (e.g. Germany, EUR, 70,000). It is filled
  only for a job in that country; an "Any other country" row covers the rest. With no matching row, salary is left for you.
  A "Salary currency" dropdown on a form gets the same row's currency.
- Click **Save**.

Anything you leave blank is never filled. That question is flagged for you instead.

### How visa questions are answered

The extension reads the job's country from the page: the posting's location, the title area or the
page title. A question that names a country ("authorized to work in the Netherlands?") uses that country
instead. The card at the top right shows which country it used.

- **Job in a country you ticked:** no sponsorship needed, and allowed to work there.
- **Job in the country you live in, with a temporary permit:** "Do you *currently* need sponsorship?"
  gets No and "Are you authorized to work here?" gets Yes. "Will you need it now *or in the future*?"
  still gets Yes, because the permit runs out.
- **Job anywhere else:** needs sponsorship, not yet allowed to work there.
- **Country not found on the page:** the question is left for you.

## Use

Open the application form and click the icon (or press **Alt+Shift+F**).

- **Green** outline: filled. **Amber**: left for you, listed in the card at the top right.
- The number on the icon shows how many fields were filled; amber means something needs you.
- Fields that already hold a value are never overwritten, so clicking twice is safe.

## Get updates

Your settings and CV are kept as long as the extension stays in **the same folder**.

- **If you cloned with git:** run `git pull` in the folder.
- **If you downloaded the ZIP:** download it again and copy the new files over the old ones in the same folder.
  Don't load a new folder, because Chrome treats it as a different extension and your settings won't carry over.

Then open `chrome://extensions` and click the reload arrow on **Job Autofill**.

## What it never does

It never clicks Submit or ticks a consent box. It never answers race, ethnicity, veteran, disability or
sexual-orientation questions. It never fills a salary for a country you haven't set one for, never touches a CAPTCHA, and it never attaches a cover letter.
LinkedIn Easy Apply's saved-résumé picker is left to you.

## Trying a change

`test/form.html` is a mock application form. Run `python3 -m http.server 8765` in the folder, open
`http://localhost:8765/test/form.html`, and in the console run
`await jobAutofill({ ...DEFAULT_PROFILE, firstName: 'Test', email: 'test@example.com' }, null)`.

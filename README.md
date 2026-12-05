# Afflix Media – Team Assessment

A small web app for running the Afflix Media team tests (Level 1, Level 2, Level 3 and Ads Manager).

- `index.html`: the candidate test. Candidates open their personal link (`index.html?code=AF-XXXXXX`).
- `admin.html`: the admin panel. Create test links, see submissions, grade written answers, export CSV.

Answers, codes, grades and the **answer key** live in a Google Sheet through a Google Apps Script.
The answer key is never part of this public site.

## Connect the site to the Google Sheet

1. Set up the Apps Script backend (see the instructions at the top of `Code.gs`, which is shared separately, not in this repo).
2. Paste the Web app URL into `config.js`:
   ```js
   window.AFFLIX_CONFIG = { apiUrl: 'https://script.google.com/macros/s/XXXX/exec' };
   ```
3. Commit. GitHub Pages updates within a minute.

## Using it

1. Open `admin.html`, sign in with the admin password set in `Code.gs`.
2. **Test links & codes** → pick a paper → paste names (and emails) → **Create links** → send each person their link.
3. Candidates take the test. It is timed, autosaves in the browser, records tab switches and pastes outside the AI sections, and submits itself when time runs out.
4. **Submissions** → open a candidate → multiple-choice questions and sample-approval grids are scored automatically; score each written answer against the grading key shown beside it → **Save grades**.
5. **Export CSV** for a results sheet. Everything is also visible in the Google Sheet itself.

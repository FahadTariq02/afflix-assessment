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

1. **Overview** (`admin.html`): the full process, live counts and the four papers.
2. **Papers**: download any paper as a PDF (question paper, or with the answer key for graders), or **Edit** it: change, add, reorder or delete sections and questions, set correct options, grid answers, points and grading keys, then **Save new version**. People already in a test keep the version they started. **Restore original** brings back the built-in paper.
3. **Test links**: pick a paper, paste names (and emails), **Create links**, send each person their own link.
4. Candidates take the test: timed, autosaves, records tab switches and pastes outside the AI sections, submits itself at zero.
5. **Submissions**: open any candidate. Multiple-choice and grid answers are auto-scored; you can override any of them (the original auto score stays visible and **Reset to auto** undoes it). Score written answers against the key, add comments, set the **final rating** (auto from the total, or pick one yourself), add notes, **Save grades** or **Save & next**.
6. **Export CSV** for a results sheet. Everything is also in the Google Sheet.

Rating bands (auto): 80+ Ready for next tier · 60–79 Solid at current tier · 40–59 Needs coaching · below 40 Not a fit.

# PhD OS

A personal dashboard for preparing PhD applications in aerospace research. It keeps literature, skills, daily habits, university applications and progress reviews in one place.

PhD OS runs entirely in the browser. There is nothing to install, no account to create, and your data stays on your own device.

## Getting started

1. Download the code: click **Code → Download ZIP** and extract it, or clone the repository:

   ```bash
   git clone https://github.com/Thusha007/phd_os.git
   ```

2. Keep `index.html`, `app.js` and `style.css` in the same folder.
3. Open `index.html` in a modern browser.

An internet connection is needed for the charts and fonts, which load from online sources.

## Features

**Mission control**
- **Dashboard:** deadline countdown, readiness score, priorities and recent activity
- **Daily Journal:** hours, papers read, reflections and logging streak
- **Daily Promises:** daily and weekly habits with scores and long-term trends
- **Tasks:** Kanban board and calendar, with recurring tasks
- **Timeline:** milestones, each with its own countdown

**Research**
- **Literature:** paper library with summaries, critiques and ratings
- **Web Links:** saved links, with bookmark import from Chrome, Edge, Brave and Firefox
- **Knowledge Graph:** papers sorted automatically into 20 aerospace research areas
- **Direction Analysis:** strong areas, weak areas and possible research gaps
- **Idea Bank** and **Publications:** research ideas and manuscript progress

**Growth**
- **Skill Tracker:** current and target levels, with progress history
- **Courses:** online courses, topics learnt and certificates
- **6-Week Upskilling Plan:** weekly checklists for Python, machine learning and AI for CFD
- **Skill Gap Analysis:** your skills compared with what papers and PhD listings ask for
- **Readiness Engine:** weighted score across six areas
- **AI Mentor:** a log for feedback you paste in from AI tools or mentors

**Applications**
- **Universities**, **Supervisors** and **Opportunities:** deadlines, contacts, funding and status

**Reviews and data**
- **Weekly Review**, **Monthly Review**, **Analytics** and **Global Search**
- **Export / Import:** JSON backup, CSV tables, Markdown digest and print to PDF

## Your data

Everything you enter is saved in your browser's local storage. It is not part of this repository, and other people who open the app cannot see it.

- Clearing your browser data deletes your entries, so export a **Full backup (JSON)** regularly from the **Export / Import** page.
- To move to another browser or computer, export a backup from the old one and import it in the new one. Importing replaces the data already in that browser.
- Do not upload backup files to this repository, because they contain your personal entries.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `/` | Search |
| `N` | Quick add |
| `J` | Open today's journal entry |
| `P` | Open today's promises |

## Customising

Most settings are near the top of the relevant section in `app.js`:

| What to change | Where |
|---|---|
| Research areas, starting skills, milestones, readiness weights | `CONFIG` |
| Daily and weekly habits | `PROMISE_GROUPS` |
| Meal and sleep times | `PROMISE_MEALS`, `PROMISE_SLEEP` |
| Six-week plan content | `SIX_WEEK_TEMPLATE` |
| Colours and fonts | Top of `style.css` |

The mission deadline can be changed inside the app, on the **Export / Import** page.

## Built with

HTML, CSS and JavaScript, with [Chart.js](https://www.chartjs.org/) for the charts.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and navigation |
| `app.js` | App logic and all pages |
| `style.css` | Design, dark and light themes |

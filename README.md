# Cougar Commons: UH Sugar Land Student Center

*Your space between classes.*

A website for **Cougar Commons**, the new student center at UH Sugar Land. Most UH Sugar Land students commute, and many take classes on both campuses. When they plan their day they want answers to three questions: **Is the building open? Can I get a room? When is the next shuttle?** This site is built to answer those three questions quickly, especially on a phone.

**Developer:** Alexander Kirwa · [akkirwa@cougarnet.uh.edu](mailto:akkirwa@cougarnet.uh.edu)
**Course:** CIS 2336 Web Application Development · University of Houston · Fall 2026

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)

### About the project

- **What it does:** shows the building hours with an "Open now" label, lists the five bookable rooms, takes room bookings that a Node.js server confirms or declines, shows the next campus shuttle with an estimated arrival, and answers five common questions.
- **Who it's for:** commuting students. The two personas from my Phase 1 plan shaped the features. Maya needs hours she can trust and a room that's actually free. Daniel needs to know when the shuttle really arrives and when the last one leaves.
- **Why these technologies:** plain HTML, CSS and JavaScript on the front end, so every course topic is visible in the code. Node.js and Express on the back end handle the GET and POST requests for bookings.
- **Challenges:** preventing double bookings (checking whether two time ranges overlap), running the same validation rules in the browser and on the server, giving useful alternatives when a booking is declined, and estimating shuttle arrivals that allow for rush-hour traffic.
- **Not included (by design):** user logins, a database, payments and live GPS. Bookings are kept in memory, and shuttle times come from a schedule.
- **Future ideas:** save bookings in a database, sign in with UH credentials, cancel or change a booking, email confirmations, and live shuttle tracking.

---

## Table of Contents

1. [Project Structure](#project-structure)
2. [How to Install and Run the Project](#how-to-install-and-run-the-project)
3. [How to Use the Project](#how-to-use-the-project)
4. [How the Back End Works (API)](#how-the-back-end-works-api)
5. [Booking Rules and Validation](#booking-rules-and-validation)
6. [How the Shuttle Estimate Works](#how-the-shuttle-estimate-works)
7. [How to Test](#how-to-test)
8. [Requirements Checklist](#requirements-checklist)
9. [Credits](#credits)
10. [License](#license)

---

## Project Structure

```text
CIS2336-FA26-project-AlexanderKirwa/
├── frontend/
│   ├── index.html        Home: welcome banner, hours + "Open now", Next Shuttle, video, Developer Contact
│   ├── spaces.html       Spaces & Amenities: the five rooms (filter by group size) and what else is in the building
│   ├── roombooking.html  Book a Room: booking form, live availability, confirmation or decline
│   ├── FAQ.html          Five questions that open and close, plus a search box
│   ├── reference.html    References & AI Prompts: prompts, media credits, other sources
│   ├── script.js         All client-side JavaScript (menu, hours, shuttle, filters, form, FAQ, tabs)
│   └── styles.css        All styles (colors and fonts from my Phase 1 Visual Direction)
├── backend/
│   └── app.js            Node.js + Express server (port 8080), bookings stored in a JavaScript object
├── package.json
├── .gitignore
└── README.md
```

The file names follow the course starter template (`FAQ.html`, `roombooking.html`, `reference.html`). The Spaces page from my sitemap was added as `spaces.html`.

## How to Install and Run the Project

**You need:** [Node.js](https://nodejs.org) 18 or newer (npm comes with it).

1. Open the project folder (the one that contains `frontend` and `backend`) in VS Code.
2. Open a terminal (**Terminal → New Terminal**) and install Express:

   ```bash
   npm install
   ```

3. Start the server:

   ```bash
   node backend/app.js
   ```

   You can also run `npm start`. The terminal should show:

   ```text
   Cougar Commons is running at http://localhost:8080
   ```

4. Open **http://localhost:8080** in a browser.

> Always open the site through `http://localhost:8080`, not by double-clicking an HTML file. The booking page needs the server to load the rooms, check availability and save bookings.

Press `Ctrl + C` in the terminal to stop the server. Bookings live only in memory, so restarting the server clears them.

## How to Use the Project

| Page | What to try |
| --- | --- |
| **Home** | The menu is built by JavaScript from a list in `script.js`. On a phone it becomes a ☰ menu. The hours table marks today with "Open now" or "Closed now". **Next shuttle** shows both shuttles with the scheduled arrival, the estimated arrival, and "On time" or "Traffic delay likely". Open **View full schedule** for every trip. **Developer Contact** is next to the video. |
| **Spaces** | Filter the five rooms by group size (1–4, 5–8, 9+, quiet zone). **Book this** opens the booking form with that room already chosen. |
| **Book a Room** | Fill in the form. Each field is checked when you leave it, and a red message appears under it without erasing what you typed. The **Live availability** box shows every hour of the chosen day as free, booked or past. Tap a green hour to pick it. **Check & Reserve** sends the booking to the server, which replies with a green confirmation and code, or a red decline that suggests other times and rooms. |
| **FAQ** | Click a question to open it, and click again to close it. The search box filters the questions. Keyboard users can press Tab and Enter, and use the arrow keys to move between questions. |
| **References** | Tabs for AI Prompts Used, Media Credits and Other Sources. |

**Demo bookings:** when the server starts, it adds a few bookings for the next open day, so you can see a decline right away:

| Room | Booked |
| --- | --- |
| Collaboration Lab (R3) | 10:00 a.m.–12:00 p.m. and 2:00–4:00 p.m. |
| Sugar Land Pod (R2) | 11:00 a.m.–12:00 p.m. |
| Cougar Conference Room (R4) | 1:00–3:00 p.m. |
| Brazos Study Room (R1) | 4:00–5:00 p.m. |

**Shuttle demo time:** the homepage reads an optional `now` value from the address bar, so you can see rush hour (or a weekend) at any time of day:

- http://localhost:8080/?now=2026-12-03T16:05 shows Thursday at 4:05 p.m. Shuttle 1 shows "Traffic delay likely" and Shuttle 2 shows "On time".
- http://localhost:8080/?now=2026-12-05T11:00 shows Saturday. There's no weekend service, so it shows Monday's first trips.

## How the Back End Works (API)

`backend/app.js` uses Express to serve the `frontend` folder and answer these requests. All bookings are stored in one JavaScript object, `bookings[roomId][date]`. Nothing is permanent.

| Method | Address | What it does |
| --- | --- | --- |
| `GET` | `/api/rooms` | The five rooms (name, code, seats, features), the building hours, and the booking rules |
| `GET` | `/api/availability?room=r3&date=2026-12-03` | Every hour of that day marked `free`, `booked` or `past`. Add `&start=14:00&duration=2` to check one exact request |
| `POST` | `/api/bookings` | Checks the booking and replies **201 confirmed**, **400 declined** (a form problem) or **409 declined** (the room is taken, or that PSID already has an active booking) |

Example booking (the JSON that `script.js` sends):

```json
{
  "fullName": "Maya Ortiz",
  "psid": "1234567",
  "email": "mortiz@cougarnet.uh.edu",
  "roomId": "r3",
  "partySize": 6,
  "date": "2026-12-03",
  "startTime": "17:00",
  "duration": 2,
  "purpose": "Group study",
  "notes": "",
  "agree": true
}
```

Room IDs: `r1` Brazos Study Room (4 seats), `r2` Sugar Land Pod (2), `r3` Collaboration Lab (8), `r4` Cougar Conference Room (12), `r5` Quiet Study Room (6).

The form also has `action="/api/bookings" method="post"`, so it still works with JavaScript turned off. The server then replies with a simple HTML page instead of JSON.

## Booking Rules and Validation

The browser checks every field first for quick feedback. The server checks everything again and has the final say.

| Field | Rule |
| --- | --- |
| Full name | Required; first and last name |
| PSID | Required; exactly 7 digits |
| UH email | Required; ends in `@uh.edu` or `@cougarnet.uh.edu` |
| Room | One of the five rooms |
| Party size | Whole number from 1 up to the room's seats |
| Date | Today up to 14 days ahead; not a Sunday (closed) |
| Start time | On the hour, during building hours, not already started |
| Duration | 1, 2 or 3 hours, and the booking can't go past closing time |
| Purpose | Required |
| Notes | Optional; up to 200 characters |
| Room rules checkbox | Must be checked |

Building hours: Monday–Thursday 7 a.m.–10 p.m., Friday 7 a.m.–8 p.m., Saturday 10 a.m.–6 p.m., closed Sunday.

After the fields pass, the server checks two more things:

1. **Is the room free?** Two bookings clash if one starts before the other ends. Back-to-back bookings, such as 2–4 and 4–5, are fine. If the room is taken, the decline suggests up to three other free times for the same room and up to two other rooms that fit the group.
2. **One active booking per PSID.** A PSID can't hold a second booking until its current one has ended.

## How the Shuttle Estimate Works

The schedule lives in `SHUTTLE` at the top of `script.js`. The shuttles run Monday–Friday, every 30–45 minutes.

- **Shuttle 1:** UH Main Campus → UH Sugar Land
- **Shuttle 2:** UH Sugar Land → UH Main Campus (last trip 10:15 p.m.)

Scheduled arrival = departure + 35 minutes. When a trip runs into rush hour, the **estimated arrival** adds 20 minutes and the card shows **Traffic delay likely**. Morning traffic heads into Houston, so Shuttle 2's rush hour is 6:30–9:00 a.m. Evening traffic heads out, so Shuttle 1's is 3:30–6:30 p.m. The panel updates every 30 seconds.

## How to Test

With the server running, open a second terminal:

```bash
curl http://localhost:8080/api/rooms
```

```bash
curl "http://localhost:8080/api/availability?room=r3&date=2026-12-03&start=14:00&duration=2"
```

```bash
curl -X POST http://localhost:8080/api/bookings -H "Content-Type: application/json" -d "{\"fullName\":\"Maya Ortiz\",\"psid\":\"1234567\",\"email\":\"mortiz@uh.edu\",\"roomId\":\"r5\",\"partySize\":3,\"date\":\"2026-12-03\",\"startTime\":\"10:00\",\"duration\":1,\"purpose\":\"Group study\",\"agree\":true}"
```

Change the dates to an upcoming Monday–Saturday within 14 days. Send the same booking twice: the first reply is **confirmed**, and the second is **declined** because the room is taken.

Manual checks in the browser:

1. Press **Check & Reserve** on an empty form. Every required field shows a message, and a summary at the top links to each one.
2. Type `maya@gmail.com` as the email. You're asked for a UH address.
3. Choose the Sugar Land Pod (2 seats) with a party of 4. You get a seats message.
4. Pick a Sunday. You're told the building is closed, and no start times are offered.
5. Pick a Friday, 7:00 p.m., for 3 hours. You're told it goes past closing time (8:00 p.m.).
6. Book the Collaboration Lab on the demo day at 2:00 p.m. for 2 hours. It's declined with other times and rooms to try. Click a suggestion, then submit again to get a confirmation code.
7. Use the same PSID to book a different room. It's declined: one active booking per PSID.
8. Shrink the window to phone size. The menu turns into ☰ and nothing scrolls sideways.

## Requirements Checklist

- [x] Homepage with a navigation menu built dynamically with JavaScript
- [x] "Developer Contact" section with my name and UH email
- [x] FAQ page with 5 collapsible questions
- [x] Room booking form for 5 rooms, with field validation and room availability checks
- [x] References page that shows my AI prompts
- [x] Remotely hosted images and an embedded video
- [x] User interface best practices: responsive layout, clear labels and error messages, keyboard access, visible focus, skip link, reduced-motion support
- [x] Node.js + Express back end
- [x] GET and POST requests that process the booking form and return a confirmation or decline
- [x] Bookings stored in a JavaScript object on the server (not permanent)

## Credits

- **Planning, design and decisions:** Alexander Kirwa (Phase 1 Planning & Design document)
- **AI assistance:** Claude (Anthropic). Every prompt is listed word for word on the References page, as the course requires.
- **Photos:** [Unsplash](https://unsplash.com), Unsplash License (stock photos, not photos of UH Sugar Land)
- **Video:** "Flower" sample video from MDN Web Docs (CC0)
- **Fonts:** Poppins and Inter from Google Fonts (SIL Open Font License)
- **README guidance:** [How to Write a Good README File](https://www.freecodecamp.org/news/how-to-write-a-good-readme-file) (freeCodeCamp)

## License

This is a student project for CIS 2336 at the University of Houston. It is not an official UH website. Cougar Commons, its rooms and its shuttle schedule are made up for this project. The code is shared under the [ISC License](https://opensource.org/licenses/ISC).

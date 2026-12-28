# SeatReach

SeatReach checks whether every seat in a small table layout can be reached from the entrance at the aisle width you set, and names the one tightest gap to fix. It is for volunteer organizers who lay out tables in a community hall, school room or small exhibition without CAD.

> Planning aid on a simplified plan. It does not certify accessibility or fire-code compliance.

## Try it

- Live demo: https://driedsandwich.github.io/seatreach/
- Locally: download the repository and open `index.html` in a modern desktop browser. No install, no build step.
- Tests: open `tests.html`, `tests-placement.html`, `tests-export.html` and `tests-clipboard.html` in the browser. Each prints "ALL PASS" when its checks succeed.
- Demo video: https://youtu.be/RUyXQaavJl4

## What it does

- Shows a "Community hall" preset (6 tables, 36 seats, a 12 m x 8 m room, one entrance) as soon as the page opens.
- Lets you set the width you need to pass, from 60 to 120 cm (default 90 cm, for example a wheelchair), and recomputes live. The 120 cm entrance admits widths up to and including 120 cm when furniture leaves it clear.
- Shades in teal the floor that the mover's centre can reach. An opening exactly as wide as the mover is passable but too thin to shade. Seats that cannot be reached are drawn in orange with an icon, so color is not the only signal.
- Draws one pinch marker at the tightest gap, labeled like "70 cm gap - needs 90 cm".
- Shows a summary line, "N of M seats reachable at W cm".
- Lets you drag a table (snaps to a 10 cm grid), rotate, add or delete tables, and nudge the selected table with the arrow keys. A table that would overlap another or leave the room snaps back. Add table prefers a horizontal placement near the middle, then looks for space across the room in either orientation.
- Click a seat to draw its best route from the entrance.
- Download the plan as a PNG, copy the layout and per-seat reachability, widths, routes and pinch coordinates as JSON, or reload the preset. Check your browser’s downloads to confirm the PNG was saved. If clipboard access is unavailable, the layout is shown for manual copy.

At 90 cm the preset has three blocked seats behind T6. Their outer edge is at 1130 cm and the wall is at 1200 cm, leaving a 70 cm gap. Moving T6 30 cm left reconnects all 36 seats.

## How it works

SeatReach is a static page that runs entirely in the browser: HTML, CSS and plain JavaScript, with no build step, no external libraries and no network calls.

- `index.html`, `style.css`: layout and the drafting-paper look.
- `app.js`: drawing on a canvas, dragging, buttons and the summary.
- `core.js`: the calculator, with no screen code so it can be tested on its own.
- `tests.html`: browser assertions on `core.js`. The placement, export and clipboard test pages exercise the controls in `app.js`.

For each width, the calculator expands the furniture and wall boundaries by half the square mover’s width. It searches along the resulting horizontal and vertical boundary lines from the entrance. The centre may touch the expanded boundaries, so a gap exactly as wide as the mover passes. A seat is reachable when the square can touch the chair’s outer edge with its centre aligned along that edge. For each seat, the calculator finds the widest feasible route by testing widths at which graph lines meet. A blocked seat shows that route and its limiting width. A pinch marker spans opposing edges when they share a cross-section, or shows a square footprint at the limit.

## Limits

- Planning aid on a simplified plan. It does not certify accessibility or fire-code compliance.
- The mover is an axis-aligned square of the chosen width. Furniture placement snaps to 10 cm; measurements use the actual drawn rectangles. Measurements are not rounded to the grid. The app’s dimensions and measured widths are exactly representable in JavaScript. With fractional input supplied directly to the calculator, a width between representable numbers is rounded down by less than one floating-point step (less than 0.000000000001 cm for widths in this room). The room, furniture and mover dimensions are simplified.
- Cut from the proof of concept: real floor plans or photos, curved furniture, doors and turning circles, multiple rooms, and saving to a server or accounts.
- One rectangular room fixed at 12 m x 8 m, one fixed 1.2 m entrance, and rectangular tables fixed at 180 cm x 75 cm with 6 seats each. The app has no controls to change these sizes.
- Nothing is saved between visits. Refreshing restores the preset; PNG and JSON export are the only way to keep a record of a layout, and the app cannot load the JSON back. Nothing leaves the browser.

## How this was made

- The author is a Japanese speaker and not a software engineer. The idea was chosen by the author from nine candidates that another AI (OpenAI Codex) generated from the public hackathon brief.
- Planning: in Claude Code, the Devpost Learn Skill Pack's 1-start skill was run in the project folder, and `scope.md`, `prd.md` and `spec.md` were drafted from the Skill Pack's templates and instructions. Because of the deadline, the author asked the assistant to answer the product questions provisionally on the author's behalf. Those answers are marked [AI-provisional] in the documents. After submitting, the author reviewed them on 2026-10-27 and kept them all as written.
- The Skill Pack itself is not included in this repository. It is the event's [challengepost/learn-ai-basics](https://github.com/challengepost/learn-ai-basics) at commit `a0f0657`, installed into the project folder while building.
- Build: the code was written by OpenAI Codex, running on the author's own small home computer, from the spec. It was checked in a browser with the included `tests.html` before the demo was recorded.
- Planning documents: [devpost/scope.md](devpost/scope.md), [devpost/prd.md](devpost/prd.md), [devpost/spec.md](devpost/spec.md).
- Hosted on GitHub Pages. The demo video is a screen recording with English captions and no voice.

### In the author's words (added on 2026-11-05, after judging)

Drafted in Japanese by AI from the project records and common situations, then confirmed line by line by the author. English translation; the Japanese original follows each part.

#### Inspiration

- The situations below are close to my own experience. They do not happen only to me; I often see them around me.
  - Narrow aisles at events and venues that were hard to get through.
  - People in wheelchairs, with strollers or canes, or with large luggage having trouble at seats and aisles (seen nearby, or while moving with them).
  - Setting up desks and chairs, and noticing only after arranging them that the aisles were narrow.
  - Knowing spots in classrooms, shops and similar places where the desk layout made it hard for people to pass.
- I chose this idea from nine candidates that another AI generated, picking one that would help with a problem at familiar, everyday events.
- I chose an idea whose change can be seen at a glance in a video.
- I did not want to stop at one project; I wanted to try by submitting as many as I could.

Original (Japanese): 下の場面は自分の体験に近い。自分だけに発生でなく身の回りで見ることが多い。／催しや会場で通路が狭くて通りにくかった。／車いす・ベビーカー・杖・大きな荷物の人が席や通路で困っているのを見た（または一緒に移動して困った）。／机や椅子を並べる設営をして並べた後で通路が狭いと気づいた。／教室や店などの机の配置で人が通りにくい所があるのに気づいていた。／別の AI が出した 9 案から身近な催しの困りごとに効く物を選んだ。／動画で変化がひと目で分かる案を選んだ。／1 本で終わらせず出せる数を増やして挑戦したかった。

#### Challenges we ran into

- The registration and submission fields were in English, and each time I had to choose, I needed a translation and a recommendation.
- When I was asked about my "confidence" before building anything, I had nothing to judge it by.
- I submitted two projects starting about two hours before the deadline, so it was a race against time.
- I could not make time to answer the planning interview myself, so I had the AI answer provisionally.
- Right before submitting, saving stopped because of a field's character limit (255 characters).
- The steps that needed my own hands, such as switching to the account I use for posting videos, all piled up at the end.

Original (Japanese): 登録や提出の欄が英語で、選ぶたびに訳と推奨が要った。／作る前の時点で「自信」を聞かれても、判断の材料が無かった。／締切の約 2 時間前から 2 本を出したので、時間との勝負だった。／計画の聞き取りに自分で答える時間を取れず、AI に仮に答えさせた。／提出の直前に、欄の字数の上限（255 字）で保存が止まった。／動画の投稿用のアカウントを切り替えるなど、自分の手が要る所が最後に重なった。

#### Accomplishments that we're proud of

- Without writing code, I got both projects submitted before the deadline.
- Both projects have a page judges can try without an account, and tests that check how they work.
- I did not hide the parts I left to AI; I wrote them in the submission text and the planning documents.

Original (Japanese): コードを書かずに、2 本を締切の前に出しきった。／2 本とも、審査員がアカウントなしで触れる頁と、動きを確かめる試験が付いている。／AI に任せた所を隠さず、提出の本文と計画の文書に書いた。

#### What we learned

- If I keep the decisions and the final buttons for myself and split the building work across several AIs, something takes shape even in a short time.
- I should have finished the steps that need my own hands, such as registration, accounts and publishing, first.
- Answering the planning interview at length myself is what makes a project new.
- Next time I want to start earlier and answer the interview myself.

Original (Japanese): 決めることと最後のボタンは自分、作る作業は複数の AI に分けると、短い時間でも形になる。／登録・アカウント・公開など自分の手が要る段は、先に済ませておくべきだった。／計画の聞き取りに自分で長く答えることが、作品の新しさになる。／次はもっと早く始めて、聞き取りに自分で答えたい。

## License

MIT. See `LICENSE`.

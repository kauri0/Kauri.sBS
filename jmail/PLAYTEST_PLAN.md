# Playtest plan: 10 agents called Jade (DRAFT, not run)

Written 2026-12-21 at the operator's request. Nothing here has run yet; it needs his go-ahead (cost and AI rate limit below).

## Goal

Find what a real Jade would trip over before she plays it on 22 December: logical inconsistencies, story that is hard to follow or makes no sense, broken things, barriers, and points of confusion.

## The rules for every agent

- **Interface only.** Each agent drives a real browser through a small "hands" tool. It can take a screenshot, click at a point, type, press a key, scroll, and list or switch tabs. It cannot read page source, run JavaScript, read files in this folder or look at localStorage. Each agent runs from a working folder outside the site, with no paths to the code in its brief.
- **Knows almost nothing.** The whole brief is: "It is 22 December, your birthday. Your brother Kauri made you a website as a present (or as the way to a real present). Here is your email: <link to Jmail>. Behave like a real person would." Plus its persona (below). The agent is not told about the Cup, the lock, the brokerage or the rug.
- **Acts like a human.** It reads what is on screen at human speed, gets bored, switches tabs, does not inspect elements, and writes a think-aloud diary as it goes: one line for each action, saying what it saw, what it thinks is going on, and why it did that.
- **Own browser each.** A separate Chrome profile per agent (its own localStorage, so ten runs do not mix), always started with `--mute-audio`. Desktop 1280x800 or phone 390x760 with touch, by persona.
- **Time limit.** About 60 minutes of real time or 250 actions, whichever comes first. The site's timers are real (emails at +1, +2 and +10 minutes, Morris 3 minutes into trading, Kauri's present 2 minutes into the chaos), so runs cannot be sped up.

## The ten Jades

| # | Device | Pace | Style |
|---|---|---|---|
| 1 | Desktop | Rush | "Get to the end as fast as possible." Skims everything. |
| 2 | Phone | Rush | Same, on a phone. |
| 3 | Desktop | Rush | Clicks the first link in each email; never reads the whole email. |
| 4 | Desktop | Slow | Reads every email, the whole case and the terms. |
| 5 | Phone | Slow | Same as 4, on a phone. |
| 6 | Desktop | Medium | Answers the case questions badly on purpose (short, wrong, rude); has to get past the judges. |
| 7 | Phone | Medium | Gives as little as possible: leaves fields blank and makes up details unless a form forces her. |
| 8 | Desktop | Slow | Explorer: opens the menu, spam and drafts, replies to random senders, chats to Hamish. |
| 9 | Desktop | Medium | A real execution trader: trades sensibly, avoids leverage, does not want to go bust. |
| 10 | Phone | Rush | Chaos: chases the Enter button, mashes keys, tries to break things. |

## After the run: the debrief

1. The agent writes its report **before** it sees the intended path (so the path does not colour what it noticed).
2. It is then shown the intended path (below) and asked: where did you leave it, why, and what would have kept you on it? Which steps did you never find, and what would a hint look like?

### The intended path

1. Plays around in Jmail.
2. Opens Kauri's birthday email; the birthday page is locked, which is meant to be confusing. Wonders how to unlock it.
3. Back in Jmail, plays around some more. The Pemberton Cup invitation arrives about 2 minutes after Kauri's email.
4. Registers for the Pemberton Cup (on the web page or by replying to the email).
5. Works through the case questions, talking to Hamish.
6. Passes first time; or fails, then emails the judges to beg for a second try.
7. Live trading: plain trades first, trying to make money.
8. Optional: gets insider tips by email (Paul Morris, Max Thorne, Stephen Cohen).
9. Turns on leverage, opens the account (the long form), goes all in and goes bust.
10. Stresses about owing Kauri money (the broker's email and the bill).
11. Picks "Mystery Settlement" on PemberPay.
12. The birthday page unlocks (fanfare, "Congrendulates!"). She tries to work out where the present is while the page falls apart.
13. Kauri's "ok your actual present" email arrives 2 minutes into the chaos: the rug voucher.

## The report each agent writes

For each item: what happened, where (page, email or step), a screenshot, how bad it is (blocker / confusing / small), and whether she got past it.

- Logical inconsistencies
- Story that is hard to follow
- Story that does not make sense
- Broken things
- Barriers (stuck, or nearly gave up)
- Points of confusion
- General feedback: the best moment, the worst moment, what she would tell Kauri

## Putting the reports together

One merged list, de-duplicated and ranked by how many Jades hit each problem and how bad it is, with the screenshots attached. Plus a funnel: how many Jades reached each step of the intended path, and the median time to reach it. Fixes come afterwards, with the operator's say-so for each.

## Before it can run (operator's call)

- **AI rate limit.** `serve.mjs` allows 60 AI calls per 10 minutes, shared by everyone. Ten Jades at once would hit it, and the fallback replies would make every run look the same. Options: raise the cap for the test (and set it back after), or run 3 or 4 Jades at a time.
- **Cost.** Every email she sends, every Hamish message and every judging calls OpenRouter: roughly 30 to 80 calls per Jade. On top of that, the ten agents themselves read a screenshot at almost every step, which is the bigger cost.
- **The laptop must stay on and awake** for the whole run (the server and the AI calls live there).
- **Local or public.** The local server (127.0.0.1:8560) is simplest; the public copy tests what she will really use.
- **Build first:** the hands tool (the CDP scripts from tuning, cut down to screenshot, click, type, key, scroll and tabs, logging every action with a time and a screenshot), and one dry run with a single Jade to check the tool and the brief before starting ten.

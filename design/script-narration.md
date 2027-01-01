# Narration: draft 3 (1 January 2027)

Approved on 1 January 2027 and in the film as on-screen lines (`LINES` in `greybox/src/story.js`). Text only: Kartik dropped the voice and the ending's music the same day.

**Who speaks:** Kartik, looking back, talking to the light. "You" is always the light, and the light is always the visitor.
**The one question:** where did you come from? Asked at the window, answered behind the monitor.
**The answer:** from the black hole he carried you to. He went because you knocked, and you could only knock because he went.
**How it should sound in the reader's head:** quietly, as if to one person at night. Slower than feels natural. Never act the sad parts. Leave at least two seconds of room after every line.

| # | When | Line |
|---|---|---|
| 1 | After the third knock, as he wakes | I was asleep when you knocked. |
| 2 | The light comes out of the screen | You were just a small light. |
| 3 | He turns to the window | I only had one question. Where did you come from? |
| 4 | New York | So I got up, and I followed you. |
| 5 | Leaving Earth, the snow stops | I had never gone this far for an answer. |
| 6 | First view of space | Everything I knew was down there. It looked so small. |
| 7 | At the ship, first door | I built these. Every one of them started with a question, too. |
| 8 | The years, start | And this is where the time went. |
| 9 | The years, end | All of it led to the night you knocked. |
| 10 | Space, after some exploring | There was one place left to look. |
| 11 | The edge | This is as far as I can go. |
| 12 | The edge, after a pause | But you can go further. Let go of me. |
| 13 | The light falls in alone | *(no words; the music has been cut dead by letting go)* |
| 14 | Behind the monitor, he is asleep | That's me. I haven't gone anywhere yet. |
| 15 | After a pause, just before the knock prompt | Wake me up. |
| 16 | He wakes and looks into the glass | *(no words)* |
| 17 | He knocks back, then black | *(no words)* |
| 18 | Black, the light draws half a circle | I only went because you knocked. |
| 19 | It closes the circle | You only knocked because I went. |
| 20 | Three knocks in the dark, evenly spaced, 0.9 seconds apart | That one was for you. |
| 21 | A breath later, under it | Go and see what's out there. |


## How the lines are shown (`src/teller.js`)
- One place for all words, in the middle of the picture. The story and the instructions take turns there and never share it: the line first, the instruction after it has been read.
- A line stays about 1.5 seconds plus a third of a second for each word. In a line of two sentences the second follows a second after the first.
- While a line is up, signs, map, exit and dates dim to almost nothing. A line that comes too early waits; none is lost.

## To settle when it is built
- Lines 7 and 8 to 9 only play for visitors who go there. The story has to work without them, and it does: 1 to 6, then 10 to 21.
- If someone jumps to the ending from the map, lines 14 and 15 must still make sense by themselves.
- Every line stays on screen as a subtitle, for people with the sound off.


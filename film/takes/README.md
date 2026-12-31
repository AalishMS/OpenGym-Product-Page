# The takes

What is on the phone in the film is the OpenGym app itself, not a recording and
not a redrawing. `take.sh` copies the app at commit `a61f373`, applies
`app.patch`, and runs it in a Flutter test that taps through a workout and keeps
one picture for every sixtieth of a second of the app's own clock, at three
times the size of the screen. What the camera comes close to is kept at seven
times (`table` and `keypad`).

`app.patch` changes nothing about how the app looks or works:

- a clock that can be set, so the pictures are a sixtieth of a second apart however long each takes to draw, and the calendar is the same every time;
- a sample history that suits the story: a fourth workout this week, and a bench press ready for 80 kg;
- the test that does the filming (`test/film_test.dart`).

The history is the app's own sample data. No account and no person's log is in it.

```bash
film/takes/take.sh ../OpenGym     # about ten minutes; 210 MB in ~/.cache/opengym-film/takes
```

| Take | What is in it |
| :--- | :--- |
| `start` | Home, a tap on Start workout, the workout opening |
| `set1` `set2` `set3` | A tap on Set 1, 2 and 3 done |
| `keypad` `plus` `record` | Set 4: its weight, +2.5, and the record trophy |
| `finish` | Log all 17, and the summary counting up |
| `lifts` | Twelve weeks of the deadlift |
| `home` | Home in each of the eight accents, light and dark |

# Rotor

Hold your phone next to a machine for ten seconds. Rotor tells you if it still sounds like itself.

![Rotor on a phone](screenshot.png)

It records sound with the microphone, or vibration with the motion sensor, and compares it with earlier recordings of the same machine when it was healthy. Fixed rules decide. If you want, an AI explains the result.

No account, no installation. The sound stays on the phone until you share it yourself.

## Try it

You need the page on an https address, because phones only open the microphone there.

Open **https://martintheguitarman.github.io/rotor/** in Safari or Chrome on the phone. Or run your own copy:

1. Fork this repo.
2. In your fork, go to Settings, then Pages, and choose "Deploy from a branch", `main`, `/ (root)`.
3. Open the address it gives you in Safari or Chrome on the phone.

It keeps working offline after the first visit.

Then:

1. Tap New, then type a name or scan a QR code. Record the machine while it runs well. Save at least 3 healthy recordings. 10 from different days is better.
2. Come back later and record again. Same phone, same spot, same speed and load. Write the load in the notes box, and what else was running.
3. Green means nothing unusual was noticed, which is not proof that the machine is healthy. Amber means record again, red means go and look.

## Put a label on the machine

Under More, "This machine and its label", save the label. Print it and stick it where the phone should be held.

Scan it with the phone's camera, or with New, "Scan a QR code" inside Rotor, and that machine is selected. Then it is record, note the load, save. A phone that hasn't seen the machine before adds it by itself.

If the machine already has a QR code from somebody else, scan that one inside Rotor and give the machine a name. Rotor knows it next time, on that phone.

At work, you can also give the machine the ID it has in your other systems. It is optional, and follows along on the label and in the exported table.

Each browser keeps its own recordings, so always open Rotor in the same one. On an iPhone, a copy on the home screen counts as a separate browser.

## Take the recordings with you

Under More, "Saved recordings", tap **Pack all recordings**. You get one zip file to share or save:

- `recordings.csv`: every recording with machine ID, time in UTC, notes, verdict and measurements. Opens in Excel, and can be matched with other data by ID and time.
- `recordings/`: the sounds as wav, vibration as csv.
- `rotor-backup.json`: numbers and notes, to restore in Rotor on another phone.

Ten seconds of sound is about 1 MB. You can turn that off under Settings if you only want the numbers.

## AI, if you want it

Rotor works without AI. When something is off, it always shows a few fixed things to check first. A model can add an explanation in two ways:

- **Ask an AI app.** Hands the question to an app on your phone, or copies it. No setup.
- **Explain.** Gets the answer on the page from a model you run yourself, or any server that speaks the OpenAI chat format.

For a local model, start LM Studio, Ollama or llama-server, then:

```
python3 serve.py --ai http://localhost:1234/v1
```

Open http://localhost:8000 and the page finds the model by itself. Python is all you need. To reach it from your phone you need https in front, for example with `tailscale serve 8000`.

The model gets the numbers, the machine's name and your notes. It never gets the sound, and it never changes the verdict.

## How well does it work?

Tested on 68 ten-second clips, cut from 17 recordings of a real two-cylinder diesel generator, all made on the same day. Each clip was compared with healthy clips from other recordings. The clips were also used while building the rules, so this is not a blind test.

| Condition | Clips | Normal | Slightly unusual | Outside normal |
|---|---|---|---|---|
| Healthy | 20 | 16 | 1 | 3 |
| Air filter 50% clogged | 8 | **8** | 0 | 0 |
| Air filter 75% clogged | 8 | 0 | 4 | 4 |
| Air filter 85% clogged | 8 | 0 | 4 | 4 |
| No fuel to left cylinder | 12 | 0 | 3 | 9 |
| No fuel to right cylinder | 12 | 0 | 2 | 10 |

- It missed the half-clogged filter every time.
- 4 of 20 healthy clips were flagged. All four came from the first run of the day.
- With one healthy clip per run instead of four, it missed 9 of the 12 clips from the left cylinder. More healthy recordings matter more than anything else.

This is one engine, one place, and a proper measuring setup, not a phone. Your pump may disagree.

Run the same exam yourself with `node bench/bench.js`, and the small tests with `node --test`.

## What it can't do

- It says that something changed, not what is broken. It is a screening tool, not a safety device. Don't use it for safety or critical decisions.
- Phone vibration is limited to about 60 readings a second, so nothing above roughly 30 Hz (1,800 rpm). Bearings and gears need a real accelerometer.
- Sound levels are not calibrated decibels.
- Everything is kept in your browser, which can clear its storage. Pack your recordings now and then.

## Change it

| File | What it does |
|---|---|
| `core.js` | Measuring and the verdict. The rules are explained at the top. |
| `app.js` | The page. Your own know-how goes in `hints()`. |
| `ai.js` | The plug for the model, and the question it gets. |
| `pack.js` | Keeps the recordings on the phone and packs them. |
| `qr.js` | Makes the QR code on the label. |
| `scan.js` | Reads QR codes with the camera. |
| `serve.py` | Local server with a model behind it. |
| `bench/` | The exam. Run it before and after you change a rule. |

When you change a file, also change the version in `sw.js`.

## Credits

Idea and direction by Martin Johansson. Code written with Claude.

The recordings in `bench/` are cut from the sound in [DG-VAF](https://doi.org/10.5281/zenodo.25487279) by Mahdi Goodarzi, Abdollah Abbasi, Mohammad Asgari and Mahdieh Haddadi, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were cut into ten-second clips and stored as 16-bit numbers.

The fonts are Barlow and Barlow Semi Condensed, under the SIL Open Font License (`fonts/OFL.txt`).

QR codes are read with [jsQR](https://github.com/cozmo/jsQR), under the Apache License 2.0 (`vendor/jsQR-LICENSE.txt`).

Everything else is under the MIT license.

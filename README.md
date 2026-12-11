# Cairo Metro ticket window

A first-person Android game: you sit at the Line 1 ticket kiosk at El Marg El Gedida and sell tickets and passes to a queue of passengers, in Arabic and English.

Built for a weak phone (Android 7, Mali-400 class GPU, 2 GB RAM): it runs offline, has no internet permission, and drops its render scale when frames get slow.

## Install

1. Open the latest release: [releases](https://github.com/fahmed0168-netizen/cairo-metro-kiosk/releases/latest)
2. Download `cairo-metro-kiosk-vX.Y.Z.apk` under **Assets**.
3. Open the file on the phone and allow install from this source when Android asks.

## How the fares work

The fare counts stations travelled across the whole network, shortest path with transfers (Lines 1, 2, 3 and the Line 3 branch):

| Stations travelled | Fare | Ticket |
| --- | --- | --- |
| up to 9 | 10 EGP | yellow |
| up to 16 | 12 EGP | green |
| 17 to 23 | 15 EGP | mauve |
| more | 20 EGP | navy |

Seniors pay half: 5, 6, 8 and 10 EGP.

## Subscriptions

- 3 months: 1,045 EGP + 80 card + 5 form = **1,130 EGP**
- 1 year: 5,100 EGP + 80 card + 5 form = **5,185 EGP**

Both need two photos, a copy of the birth certificate and a completed form. The window will not issue a pass until all three are checked.

## Shift

Eight passengers per shift, then a summary: stars, passengers served, complaints, cash taken and accuracy. Start a new shift from there.

## Sound

Hall tone, footsteps, the printer, the ticket tear, coins, paper and an announcement chime. No music.

## Note

The APK is the deliverable. Everything the game needs is inside it.

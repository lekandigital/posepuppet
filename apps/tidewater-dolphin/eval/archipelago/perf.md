# Moanara against the original island: performance

Measured 2026-12-09T08:02:06.848Z through the review window (1440 x 810, nvidia ampere). Frame times are milliseconds per frame from the engine's bench (frames driven back to back, GPU time from timestamp queries), the fastest of 2 runs per view.

## The same home-cove cameras in both worlds

| View | Original wall | Moanara wall | Original GPU | Moanara GPU | Original CPU | Moanara CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| beach | 7.962 | 8.005 | 4.871 | 5.301 | 4.685 | 4.799 |
| pier | 8.494 | 8.703 | 5.111 | 5.122 | 4.683 | 4.529 |
| sunGlitter | 7.467 | 7.598 | 5.274 | 5.439 | 4.243 | 4.078 |
| village | 6.66 | 6.684 | 4.747 | 4.884 | 3.703 | 3.687 |
| underwater | 6.388 | 6.309 | 4.069 | 3.768 | 3.627 | 3.997 |
| aerial | 8.048 | 7.349 | 5.067 | 4.977 | 4.092 | 4.073 |
| palms | 6.514 | 6.842 | 4.915 | 5.121 | 3.246 | 3.481 |
| **mean** | 7.36 | 7.36 | 4.86 | 4.94 | 4.04 | 4.09 |

## Loading, memory and counts

| | Original | Moanara |
| --- | ---: | ---: |
| page load to ready (s) | 22.2 | 34.1 |
| terrain generation (s) | 2.6 | 6.7 |
| vegetation scatter + grass mask (s) | 1.5 | 4.0 |
| dolphin swim field (s) | 0.7 | 2.0 |
| JS heap after load (MB) | 449 | 843 |
| terrain samples | 2048 x 2048 at 1 m | 4096 x 4096 at 2 m |
| trees and shrubs | 18343 | 61854 |
| palms | 233 | 1584 |
| understory plants | 44816 | 163776 |
| rocks | 714 | 2814 |
| colliders | 1103 | 1983 |

## Moanara only: the far side and flight heights

| View | wall | GPU | CPU |
| --- | ---: | ---: | ---: |
| aerialNui | 6.517 | 4.336 | 3.445 |
| aerialSound | 7.816 | 4.76 | 3.702 |
| seaSound | 7.608 | 5.083 | 3.968 |
| groundSoundBeach | 6.114 | 4.64 | 2.943 |
| underSound | 6.563 | 4.407 | 3.632 |
| flightRim | 5.991 | 4.222 | 3.045 |
| flightChannel | 6.056 | 4.37 | 2.89 |

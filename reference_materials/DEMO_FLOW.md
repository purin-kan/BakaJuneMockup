# Demo flow: a mill field officer adds a farmer's new fields

A 3 to 4 minute walkthrough that shows the new features. Each step notes what the previous version
(commit `d586866`) could not do.

Scenario: a field officer has three contract plots (1 to 3) on file. A farmer brings two new fields
next to them. The officer outlines the new fields, checks their BAKA Index with one existing plot,
then runs a follow-up analysis on the other plots without losing the first results.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | In BAKA ID, type `@DSMN06` and press Enter | Red format error with an example ID | No validation |
| 2 | Complete it to `@DSMN06SOLFSGRAB1`, press Enter | Search goes to the top of the history with a BAKA ID badge; clicking a history item re-runs it | History not deduplicated or re-runnable |
| 3 | Look at the map on the start screen | All plots are drawn and numbered; the legend asks "กรุณาเลือกแปลงที่จะประมวลผล" | Plots only appeared after processing |
| 4 | Click plot 3 on the map; untick plot 1 in the list | Plot 3 turns dashed (ไม่ได้เลือก) and its checkbox clears | No selection on the map |
| 5 | Choose 🪄 อัตโนมัติ, click inside the empty field right of plot 2 | The outline follows the real field edges in the photo; plot 4 is added and ticked ("วาดอัตโนมัติ"); dates fill with the last year; cloud cover fills automatically | Auto-draw dropped the same fixed shape wherever you clicked |
| 6 | Still in อัตโนมัติ, click the tree line below plot 4 | Refused with a hint, no plot is created | No such check |
| 7 | Choose ✍ วาด, place three corners, click one far off, press ↩ ย้อนกลับ, add the last corner with a double-click | Undo removes only the bad corner; the double-click closes the outline; plot 5 ("วาดเอง") is added | Drawn shapes were not plots and had no results |
| 8 | Click ✍ วาด again to leave the tool (an unfinished outline with 3+ corners is closed, not lost); type 15 in เมฆปกคลุม | Badge changes from อัตโนมัติ to กำหนดเอง; ค่ามาตรฐาน resets it | Cloud cover could not be typed |
| 9 | Choose บาก้าอินเด็กซ์ | Its description appears under "คำอธิบายบาก้าอินเด็กซ์" | |
| 10 | Press ▶ เริ่มประมวลผล | Spinner and progress bar; the sidebar is locked | No spinner |
| 11 | Results | Cards for plots 2, 4 and 5 with charts; heatmap on those plots; the legend switches to the BAKA scale | Only preset plots had results |
| 12 | Untick 2, 4, 5; tick 1 and 3; choose ติดตามผล; press ▶ เริ่มประมวลผล | New cards for 1 and 3 are added; plots 2, 4, 5 keep their results; each card names its function | A rerun asked to clear and replaced all results |
| 13 | On plot 4 press CSV; on plot 1 press PNG; press export-all | Downloads `baka_plot4_histogram.csv`, `baka_plot1_histogram.png` and `baka_plots_1-2-3-4-5_all.csv` | No exports |
| 14 | Press the expand icon on a chart | Full-screen chart | |
| 15 | Press ยกเลิก in the system tools row | Results clear and the start screen returns; drawn plots 4 and 5 stay on the map | |

## Test run (2026-12-05, real clicks in the built-in browser)

All 15 steps worked, with no console errors. Measured results:

- Step 5: auto-draw traced a 2.46 ไร่ plot. Step 6 created no plot.
- Step 12: `store.processedPlots` held 1 and 3 (ติดตามผล) and 2, 4 and 5 (บาก้าอินเด็กซ์), each with a card.
- Step 13: the three file names above were produced.
- Map mode: ภาพถ่ายดาวเทียม was kept in `store.mapMode`.

Issues seen during the run, and their fixes (re-tested the same day):

1. The layer panel opened over the BAKA ID box and the map-mode toggle. Fixed: it is now titled
   "ระดับข้อมูล" as in `Designs/Processed.png`. It sits between BAKA ID and the toggle when there is
   room (1920 px wide), and otherwise tucks under the BAKA ID box, folded (1440 and 1024 px). Its
   header folds and unfolds it. Still open: at 1024 px with the results sidebar, the map-mode toggle
   overlaps the BAKA ID header; only about 370 px of map is left there.
2. Plot 4's card showed 20% cloud cover, not the 15% typed. Fixed: each run writes the cloud cover it
   used into the cards it produced.
3. The expanded chart said "Chart" and "Dataset 1/2". Fixed: the title is "แปลง N : <chart name>"; the
   histogram series are "ต้นช่วง <start date>" and "ปลายช่วง <end date>" (also in the CSV header); the
   line series is "BAKA Index". The dialog also closes on Esc or a click outside it.
4. Leaving ✍ วาด threw away a half-drawn outline. Fixed: with 3 or more corners the outline is closed
   into a plot; with fewer, a toast explains that it was cancelled.
5. A click right after closing the chart dialog did nothing. Cause: the fading overlay kept catching
   clicks for 200 ms. Fixed: it stops catching clicks as soon as it starts closing.

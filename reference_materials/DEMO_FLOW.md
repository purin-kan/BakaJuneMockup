# Demo flow: a mill field officer outlines a farmer's fields

A 4 to 5 minute walkthrough that shows the new features. Each step notes what the previous version
(commit `d586866`) could not do.

Scenario: a farmer brings three fields to a field officer. The app starts with no plots on file, so
the officer finds the fields on the map, outlines them (by hand and with auto-draw), names one after
the farmer, checks their BAKA Index, then runs follow-up analyses without losing the first results:
the results panel is a bank of cards that are closed one by one.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | In BAKA ID, type `@DSMN06` and press Enter | Red format error with an example ID | No validation |
| 2 | Complete it to `@DSMN06SOLFSGRAB1`, press Enter | Search goes to the top of the history with a BAKA ID badge; clicking a history item re-runs it | History not deduplicated or re-runnable |
| 3 | Look at the start screen | No plots on the map; 2.เลือกแปลง shows "ยังไม่มีแปลง วาดแปลงบนแผนที่ก่อน" and เลือกทั้งหมด is greyed out; ▶ เริ่มประมวลผล is disabled with the hint "วาดแปลงบนแผนที่และเลือกฟังก์ชันก่อนเริ่ม"; the legend asks "กรุณาเลือกแปลงที่จะประมวลผล" | Three fixed sample plots were always on the map |
| 4 | Drag the map, scroll the wheel over a field, then press − and + at the right edge | The photo pans and zooms about the cursor; the + and − buttons zoom about the map centre | The map photo was fixed |
| 5 | Choose ✍ วาด, place three corners of a field, click one far off, press ↩ ย้อนกลับ, add the last corner with a double-click | Undo removes only the bad corner; the double-click closes the outline; แปลง 1 ("วาดเอง") is added and ticked; dates fill with the last year; cloud cover fills automatically | Drawn shapes were not plots and had no results |
| 6 | Still in วาด, outline the next field; then drag the map once mid-outline before the last corner | A drag pans instead of adding a corner; แปลง 2 is added | |
| 7 | Choose 🪄 อัตโนมัติ, click inside an empty field | The outline is detected from the photo; แปลง 3 is added and ticked ("วาดอัตโนมัติ"). Known issue: on the new photo the outline can spread over neighbouring fields, and some clicks inside a field get the "ไม่พบขอบเขตแปลง" hint, so rehearse the click point first | Auto-draw dropped the same fixed shape wherever you clicked |
| 8 | Still in อัตโนมัติ, click the canal | Refused with a hint, no plot is created | No such check |
| 9 | Click ✍ วาด, place three corners, then click ✍ วาด again to leave the tool | An unfinished outline with 3+ corners is closed into แปลง 4, not lost | |
| 10 | With no tool active, click แปลง 3 on the map; untick แปลง 4 in the list | แปลง 3 turns dashed (ไม่ได้เลือก) and its checkbox clears | No selection on the map |
| 11 | In 2.เลือกแปลง press ✎ next to แปลง 1, type `ไร่นายสมชาย`, press Enter | The row shows the new name and stays ticked; the map label still shows the number 1 | Plots could not be renamed |
| 12 | Type 15 in เมฆปกคลุม | Badge changes from อัตโนมัติ to กำหนดเอง; ค่ามาตรฐาน resets it | Cloud cover could not be typed |
| 13 | Choose บาก้าอินเด็กซ์ | Its description appears under "คำอธิบายบาก้าอินเด็กซ์" | |
| 14 | Press ▶ เริ่มประมวลผล | Spinner and progress bar; the sidebar is locked | No spinner |
| 15 | Results | Cards for ไร่นายสมชาย and แปลง 2, each naming its function (บาก้าอินเด็กซ์), with Thai chart titles (เปรียบเทียบฮิสโตแกรมบาก้าอินเด็กซ์, บาก้าอินเด็กซ์: การเจริญเติบโตของอ้อย, เปรียบเทียบสัดส่วนตามบาก้าอินเด็กซ์); heatmap on those plots; the legend switches to the BAKA scale; pan the map and the heatmaps stay on their fields | Only the fixed sample plots had results; chart titles were in English |
| 16 | Untick 1 and 2; tick 3; choose ติดตามผล; press ▶ เริ่มประมวลผล | A card for แปลง 3 is added at the top; 1 and 2 keep their results; each card names its function | A rerun asked to clear and replaced all results |
| 17 | Untick 3; tick ไร่นายสมชาย only; press ▶ เริ่มประมวลผล (ติดตามผล still chosen) | A second card for ไร่นายสมชาย (ติดตามผล) appears at the top and its บาก้าอินเด็กซ์ card stays below; the map shows the newest result. Running the same plot, function, dates and cloud cover again refreshes that card instead of adding one | A plot had one card, replaced by each rerun |
| 18 | Double-click ไร่นายสมชาย in the list, change it to `ไร่สมชาย`, press Enter | Both of its cards change title at once; Esc while editing cancels, and an empty name returns to "แปลง 1" | |
| 19 | On แปลง 2 press CSV; on ไร่สมชาย's ติดตามผล card press PNG; press export-all | Downloads `baka_plot2_histogram.csv`, `baka_plot1_r4_histogram.png` (a plot with more than one card gets its card number `r4` in the name; the image title names ไร่สมชาย and ติดตามผล) and `baka_plots_1-2-3_all.csv` (one row group per card, with the plot name and function) | No exports |
| 20 | Press the expand icon on a chart of ไร่สมชาย | Full-screen chart titled "ไร่สมชาย : <Thai chart name> (<function>)" | |
| 21 | Press ✕ on แปลง 2's card | Only that card closes; the other cards stay; แปลง 2 stays on the map (its heatmap goes) and its tick does not change. Closing the last card returns to the start screen | Results could only be cleared all at once |
| 22 | Press ยกเลิก in the system tools row | All remaining cards clear at once (unlike ✕, which closes one) and the start screen returns; the drawn plots stay on the map and in the list | |
| 23 | Choose ✕ ลบแปลง and click each plot | The list returns to "ยังไม่มีแปลง วาดแปลงบนแผนที่ก่อน" and ▶ เริ่มประมวลผล is disabled again | |

## Test run of the previous version (2026-12-05, real clicks in the built-in browser)

This run used the earlier version, with three fixed sample plots (1 to 3) on file and the older
1490x778 map photo, so plot numbers and measured values below refer to that version and have not
been re-measured on the current one.

All 15 steps of that version's flow worked, with no console errors. Measured results:

- Step 5: auto-draw traced a 2.46 ไร่ plot. Step 6 created no plot.
- Step 12: `store.processedPlots` held 1 and 3 (ติดตามผล) and 2, 4 and 5 (บาก้าอินเด็กซ์), each with a card.
- Step 13: `baka_plot4_histogram.csv`, `baka_plot1_histogram.png` and `baka_plots_1-2-3-4-5_all.csv` were produced.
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
   line series is "BAKA Index" (now "บาก้าอินเด็กซ์"). The dialog also closes on Esc or a click outside it.
4. Leaving ✍ วาด threw away a half-drawn outline. Fixed: with 3 or more corners the outline is closed
   into a plot; with fewer, a toast explains that it was cancelled.
5. A click right after closing the chart dialog did nothing. Cause: the fading overlay kept catching
   clicks for 200 ms. Fixed: it stops catching clicks as soon as it starts closing.

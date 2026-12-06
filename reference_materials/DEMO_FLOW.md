# Demo flows

Flow A is the main 4 to 5 minute walkthrough that shows the new features. Flows B, C, D and E are
shorter add-ons for features Flow A does not show. Each step notes what the previous version
(commit `d586866`) could not do.

## Flow A: a mill field officer outlines a farmer's fields

Scenario: a farmer brings three fields to a field officer. The app starts with no plots on file, so
the officer finds the fields on the map, outlines them (by hand and with auto-draw), names one after
the farmer, checks their BAKA Index, then runs follow-up analyses without losing the first results:
the results panel is a bank of cards that are closed one by one.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | In BAKA ID, type `@DSMN06` and press Enter | Red format error with an example ID | No validation |
| 2 | Clear the box, then click ไร่โชคประดิษฐ์ in ประวัติการค้นหา | The search re-runs (spinner about 1 s), moves to the top of the history and the map pans to it; toast "ไปยัง ไร่โชคประดิษฐ์". Do not run a full BAKA ID here: it draws that ID's saved plot (Flow E) and the plot numbers below would shift | History not deduplicated or re-runnable |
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
| 15 | Results | On top, a ผลรวม 2 แปลง card (green edge) for the whole run: total area and cane area (the sums of the plot cards), a table of each plot's area, cane area and latest index, and combined charts (histogram counts added up, growth curve averaged by area, overall cane share). Below it, cards for ไร่นายสมชาย and แปลง 2, each naming its function (บาก้าอินเด็กซ์), with Thai chart titles (เปรียบเทียบฮิสโตแกรมบาก้าอินเด็กซ์, บาก้าอินเด็กซ์: การเจริญเติบโตของอ้อย, เปรียบเทียบสัดส่วนตามบาก้าอินเด็กซ์); heatmap on those plots; the legend switches to the BAKA scale; pan the map and the heatmaps stay on their fields | Only the fixed sample plots had results; no combined result; chart titles were in English |
| 16 | Untick 1 and 2; tick 3; choose ติดตามผล; press ▶ เริ่มประมวลผล | A card for แปลง 3 is added at the top; 1 and 2 keep their results; each card names its function. A run of one plot adds no ผลรวม card | A rerun asked to clear and replaced all results |
| 17 | Untick 3; tick ไร่นายสมชาย only; press ▶ เริ่มประมวลผล (ติดตามผล still chosen) | A second card for ไร่นายสมชาย (ติดตามผล) appears at the top and its บาก้าอินเด็กซ์ card stays below; the map shows the newest result. Running the same plot, function, dates and cloud cover again refreshes that card instead of adding one | A plot had one card, replaced by each rerun |
| 18 | Double-click ไร่นายสมชาย in the list, change it to `ไร่สมชาย`, press Enter | Both of its cards change title at once; Esc while editing cancels, and an empty name returns to "แปลง 1" | |
| 19 | On แปลง 2 press CSV; on ไร่สมชาย's ติดตามผล card press PNG; press export-all | Downloads `baka_plot2_histogram.csv`, `baka_plot1_r5_histogram.png` (a plot with more than one card gets its card number `r5` in the name; the image title names ไร่สมชาย and ติดตามผล) and `baka_plots_1-2-3_all.csv` (one row group per card, with the plot name, or ผลรวม 2 แปลง, and function). The ผลรวม card's buttons download `baka_combined_1-2_<chart>` | No exports |
| 20 | Press the expand icon on a chart of ไร่สมชาย | Full-screen chart titled "ไร่สมชาย : <Thai chart name> (<function>)" | |
| 21 | Press ✕ on แปลง 2's card | Only that card closes; the other cards stay, including ผลรวม 2 แปลง (it keeps the run as processed; deleting a plot would drop it from the ผลรวม card); แปลง 2 stays on the map (its heatmap goes) and its tick does not change. Closing the last card returns to the start screen | Results could only be cleared all at once |
| 22 | Press ยกเลิก in the system tools row | All remaining cards clear at once (unlike ✕, which closes one) and the start screen returns; the drawn plots stay on the map and in the list | |
| 23 | Choose ✕ ลบแปลง and click each plot | The list returns to "ยังไม่มีแปลง วาดแปลงบนแผนที่ก่อน" and ▶ เริ่มประมวลผล is disabled again | |

## Flow B: comparing one field under different settings

Run at 1920x950. Scenario: the officer checks one field three times, with the automatic settings, a
manual cloud cover and an earlier date range, and keeps all three result cards side by side in the
results bank. Along the way the flow shows the map-mode toggle, the ระดับข้อมูล panel, the legend
and the user manual. Dates and the automatic cloud cover follow today's date; the values below are
from a run on 2026-12-06.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | Click ภาพถ่ายดาวเทียม (top right), then click it again | It turns grey (active) and a ป้ายชื่อ row opens under it; the second click folds the row. The photo itself does not change in this mockup | |
| 2 | Choose ✍ วาด, outline one field, double-click the last corner, click ✍ วาด to leave | แปลง 1 is added; toast "เติมช่วงวันที่ให้อัตโนมัติ: ย้อนหลัง 1 ปีถึงวันนี้ (แก้ไขได้)"; เมฆปกคลุม fills to 20 (อัตโนมัติ) | |
| 3 | Choose บาก้าอินเด็กซ์, press ▶ เริ่มประมวลผล | The card shows "เมฆปกคลุม : 20%" and "ช่วงวันที่ : 2025-12-06 ถึง 2026-12-06"; ภาพถ่ายดาวเทียม is still selected; ระดับข้อมูล opens between BAKA ID and the toggle | Picking a function started processing at once; cards showed no date range |
| 4 | Click the ระดับข้อมูล header twice | It folds to its header (ขยาย), then unfolds (ย่อ). On a narrower window (for example 1440 px) ระดับข้อมูล sits under BAKA ID and starts folded, so the first click unfolds it | Titled เลเยอร์ข้อมูล |
| 5 | Press ▶ เริ่มประมวลผล again, changing nothing | Still one card: the same plot, function, dates and cloud cover refresh it | |
| 6 | Type 15 in เมฆปกคลุม, press Enter, press ▶ เริ่มประมวลผล | Badge กำหนดเอง; a second แปลง 1 card (เมฆปกคลุม : 15%) is added on top; the 20% card stays below | |
| 7 | Set ถึงวันที่ to 30 June 2026 | วันที่ fills itself to 30 June 2025 (1 year back); hint "ช่องที่กำหนดเองจะไม่ถูกเปลี่ยนอัตโนมัติ"; cloud cover stays 15 (กำหนดเอง) | |
| 8 | Press ค่ามาตรฐาน | Cloud cover returns to อัตโนมัติ: 70, hint "อัตโนมัติจากฤดูฝน (เดือนของวันที่สิ้นสุด)" | |
| 9 | Press ▶ เริ่มประมวลผล | A third card on top: "ช่วงวันที่ : 2025-06-30 ถึง 2026-06-30", เมฆปกคลุม 70%. Three runs of one plot can be compared | One card per plot, replaced by each run |
| 10 | Press ย่อ on the top card, then ย่อ on the legend | The card folds to its header (✕ stays); the legend folds to its ขยาย button | |
| 11 | Press ขยาย on คู่มือการใช้งาน, click การประมวลผล, press ย่อ | Six topics on the left, the chosen topic's text on the right | |
| 12 | Click แผนที่ | The toggle switches back and its row shows ที่ลาดชัน instead of ป้ายชื่อ. Neither checkbox changes the map in this mockup | |
| 13 | Press ⛶ at the right edge of the map, drag the map, then press Esc | Every panel hides (sidebars, BAKA ID, toggle, legend, คู่มือ); the map, the plot and its heatmap, ⛶ and + / − stay and the map still pans. Esc (or ⛶ again) brings every panel back as it was | The button did nothing |
| 14 | In the header's Search places box type `ไร่โชคประดิษฐ์` and press Enter | The map pans to a spot for that place (the same search always lands in the same place) and the toast says "ไปยัง ไร่โชคประดิษฐ์". The mockup has no real place lookup | The header search did nothing |

## Flow C: editing plots

Run at 1920x950. Scenario: the officer makes mistakes while outlining, fixes them with undo, Esc and
the move tool, names a plot, and later deletes plots that already have results. Outline แปลง 2 on a
field near the right edge of the map, where the results panel will open.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | Choose ✍ วาด, place two corners, press ↩ ย้อนกลับ three times | The first two presses remove one corner each; the third shows "ไม่มีจุดให้ย้อนกลับ"; วาด stays active | Only ✍ วาด and 🖐 มือ; no undo |
| 2 | Place two corners, click ✍ วาด to leave | Toast "ยกเลิกการวาด: ต้องมีอย่างน้อย 3 จุดเพื่อสร้างแปลง"; no plot is created (3+ corners would be kept, Flow A step 9) | |
| 3 | Choose ✍ วาด, place three corners, press Esc; then place four corners and press Enter | Esc clears the outline and วาด stays active; Enter closes the outline into แปลง 1 | |
| 4 | Outline a field near the right edge of the map, double-click the last corner, click ✍ วาด to leave | แปลง 2 is added | |
| 5 | Choose 🖐 ขยับแปลง, drag แปลง 1 onto the next field, then drag an empty part of the map | Hint "ลากรูปแปลงเพื่อย้าย"; the outline and its number move; dragging empty map pans instead | No move tool |
| 6 | Press ✎ next to แปลง 1, type `ไร่ทดลอง`, press Esc; press ✎ again, type `ไร่ทดลอง`, press Enter | Esc keeps "แปลง 1"; Enter saves ไร่ทดลอง | Plots could not be renamed |
| 7 | Press ✎ next to แปลง 2, type `ชื่อชั่วคราว`, press Enter; press ✎ again, delete the text, press Enter | An empty name returns the row to "แปลง 2" | |
| 8 | Choose ติดตามผล, press ▶ เริ่มประมวลผล | The results panel opens over the right of the map, and the map pans so แปลง 2 is not hidden behind it; a ผลรวม 2 แปลง card, then cards for ไร่ทดลอง and แปลง 2 | |
| 9 | Drag the map far away from the plots, then press กลับไปที่แปลง | The map pans (and zooms if needed) to both ticked plots, between the two side panels and clear of the legend; toast "ซูมไปที่แปลงที่เลือก (2 แปลง)" | The button did nothing |
| 10 | Choose 🖐 ขยับแปลง, drag แปลง 2 a little, click 🖐 ขยับแปลง to leave | Its heatmap moves with the outline | |
| 11 | Choose ✕ ลบแปลง, click แปลง 2, then ไร่ทดลอง | Hint "คลิกรูปแปลงเพื่อลบ"; แปลง 2's card goes with it and ไร่ทดลอง's stays; deleting ไร่ทดลอง removes the last card and the start screen returns with "ยังไม่มีแปลง วาดแปลงบนแผนที่ก่อน" | No delete tool |
| 12 | Click ✕ ลบแปลง to leave, then outline a new field with ✍ วาด | It is แปลง 3: numbers of deleted plots are not reused | |

## Flow D: a narrow screen and recovering from mistakes

Run at 1024x768, the minimum supported width. Scenario: on a small laptop the officer follows the
start button's hints, re-runs a past search, cancels a run started by mistake without losing earlier
results, and clears the results bank card by card. Outline both plots in the middle of the visible
map, before the first run.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | Choose บาก้าอินเด็กซ์ before drawing anything | ▶ เริ่มประมวลผล stays disabled; the hint changes from "วาดแปลงบนแผนที่และเลือกฟังก์ชันก่อนเริ่ม" to "วาดแปลงบนแผนที่อย่างน้อย 1 แปลงก่อนเริ่ม" | Picking a function started processing at once |
| 2 | Choose ✍ วาด, outline two neighbouring fields (double-click each last corner), click ✍ วาด to leave | แปลง 1 and 2 are ticked; the button is enabled, hint "พร้อมประมวลผล "บาก้าอินเด็กซ์"" | |
| 3 | Untick both plots, then tick แปลง 1 again | With none ticked the button is disabled, hint "เลือกแปลงอย่างน้อย 1 แปลงในข้อ 2 ก่อนเริ่ม"; ticking แปลง 1 enables it | |
| 4 | In BAKA ID's ประวัติการค้นหา, click ไร่โชคประดิษฐ์ | A spinner runs for about 1 s with the search box locked, then the item moves to the top and the map pans; toast "ไปยัง ไร่โชคประดิษฐ์". (Clicking a BAKA ID would add its saved plot, Flow E) | History items could not be re-run |
| 5 | Type `13.75,100.50` in BAKA ID, press Enter | Accepted (no format error) and added on top with a พิกัด badge; the map pans to a spot for that location, toast "ไปยัง 13.75,100.50" | Searches did not move the map |
| 6 | Press ▶ เริ่มประมวลผล | At this width the map-mode toggle folds to two icons above the fullscreen and zoom buttons; the BAKA ID box narrows to stay clear of it; ระดับข้อมูล tucks under BAKA ID, folded (ขยาย) | |
| 7 | Click the ระดับข้อมูล header twice | It unfolds under BAKA ID, then folds again | |
| 8 | Tick แปลง 2, choose ติดตามผล, press ▶ เริ่มประมวลผล, then press ยกเลิก in the กำลังประมวลผล box | Back to the results screen with only the บาก้าอินเด็กซ์ card; no card is added | Cancel returned to the start screen |
| 9 | Press ▶ เริ่มประมวลผล and let it finish | ผลรวม 2 แปลง (ติดตามผล) on top, then แปลง 1 and แปลง 2 (ติดตามผล), and แปลง 1 (บาก้าอินเด็กซ์) below; the map pans so แปลง 2 is not behind the results panel | |
| 10 | Press ✕ on each of the four cards, top to bottom | Each closes with a toast such as "ปิดผลลัพธ์ ผลรวม 2 แปลง (ติดตามผล) แล้ว". After the last: start screen, results panel and ระดับข้อมูล hidden, toggle back to แผนที่ / ภาพถ่ายดาวเทียม labels, both plots still ticked | Results could only be cleared all at once |
| 11 | Press ▶ เริ่มประมวลผล, then ยกเลิก in the เครื่องมือระบบ row while it runs | With no earlier results, the start screen returns and no card is added | |

## Flow E: BAKA ID as a saved plot

Run at 1920x950 on a fresh load. Scenario: the farmer's fields are already registered under BAKA IDs,
so the officer pulls them up by ID instead of outlining them. A BAKA ID works like a saved plot: the
first search draws its stored field outline as a plot; while that plot is on the map, searching the
ID again goes to it. The mockup stores 9 field outlines; the two demo IDs have fixed, neighbouring
fields and any other valid ID gets a free one.

| # | Action | What to point out | Previous version |
|---|--------|-------------------|------------------|
| 1 | In ประวัติการค้นหา click @DSMN06SOLFSGREFL | After the 1 s spinner, แปลง 1 appears on its field, ticked, with a BAKA ID badge in 2.เลือกแปลง (hover shows the ID); the map zooms to it and the outline flashes; toast "เพิ่มแปลง 1 จาก @DSMN06SOLFSGREFL". Dates and cloud cover fill as for a drawn plot | A BAKA ID search only went to a plot drawn by hand |
| 2 | Type `@DSMN06SOLFSGRAB1` in BAKA ID, press Enter | แปลง 2 appears on the neighbouring field; toast "เพิ่มแปลง 2 จาก @DSMN06SOLFSGRAB1" | |
| 3 | Drag the map away, then click @DSMN06SOLFSGREFL in the history again | No new plot: the map returns to แปลง 1 and it flashes; toast "@DSMN06SOLFSGREFL : แปลง 1" | |
| 4 | Type `@ABCDEFGHIJKLMNOP`, press Enter | Any valid ID gets a free saved field: แปลง 3 appears on another saved field, east of the first two | |
| 5 | Choose ✕ ลบแปลง, click แปลง 3, click ✕ ลบแปลง again to leave; search `@ABCDEFGHIJKLMNOP` again | The plot comes back on the same field as แปลง 4 (numbers are not reused) | |
| 6 | Rename แปลง 1 to `ไร่นายสมชาย` (✎, Enter), then click @DSMN06SOLFSGREFL in the history | The ID still finds its plot under the new name; toast "@DSMN06SOLFSGREFL : ไร่นายสมชาย" | |
| 7 | Untick แปลง 4, choose บาก้าอินเด็กซ์, press ▶ เริ่มประมวลผล | A ผลรวม 2 แปลง card, then cards titled "ไร่นายสมชาย (@DSMN06SOLFSGREFL)" and "แปลง 2 (@DSMN06SOLFSGRAB1)": a card names the BAKA ID instead of วาดเอง | |
| 8 | Press ▶ เริ่มประมวลผล again and, while it runs, type `@ZZZZZZZZZZZZZZZZ` in the header's Search places box and press Enter | No plot is added during processing; toast "รอให้ประมวลผลเสร็จก่อนเพิ่มแปลงจาก BAKA ID". When all 9 saved fields are on the map, a new ID gets "ไม่พบแปลงที่บันทึกไว้ของ …" | |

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

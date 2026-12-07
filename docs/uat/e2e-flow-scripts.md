# End-to-end flow scripts (UAT round 1)

These scripts follow one load through the whole platform: **enquiry, requirement post, vendor notification, quote, placement, escalation, reports**. Run them in order with the same sample load, so the result of one script is the starting point of the next. Run each script in English first. Then repeat the screens of E2E-03, E2E-08 and E2E-11 in Hindi.

Prepared logins, demo data and how to record results are in [README](README.md). Detailed module scripts with the same flows are in `docs/process/uat/`. The tables in this folder tie each step to a user story.

**Sample load used in every script (all fictional):** client DEMO-C1, route Mumbai to Pune, 2 vehicles of "CONTAINER 20ft", broker Demo Transport Co (DEMO-V1), rate about ₹23,500 per vehicle. Write the real numbers you get (enquiry number, placement number) in the Notes of E2E-01 and E2E-07, and re-use them below.

**Columns:** Pass / Fail: write Pass or Fail. Defect ID: the ID from the consolidated defect list (see [defect-list-template.md](defect-list-template.md)). If a step fails, note it, take a screenshot, raise the defect and carry on if you can.

---

## E2E-01 Create and post an enquiry

|                |                                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Roles and apps | Marketing Executive (mkt.mumbai@atol.local), web portal                                            |
| Stories        | US-M03-01, US-M03-05, US-M03-06, US-M03-07, US-M03-09, US-M05-08, US-M14-01                                   |
| Precondition   | Client DEMO-C1 has a contact. Route Mumbai to Pune exists. Vendors are mapped to the route.        |
| Priority       | P1                                                                                                 |

| #   | Step                                                                                                                                                              | Expected result                                                                                                                           | Pass / Fail | Defect ID |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Open **Enquiries** and click **New enquiry**. Choose "Single vehicle".                                                                                            | The form opens with one route and one vehicle line.                                                                                       |             |           |
| 2   | Choose client DEMO-C1 and a contact. From Mumbai, To Pune, vehicle type "CONTAINER 20ft", 2 vehicles. Loading date and time tomorrow. Priority "Urgent".          | "Route found" with the distance shows. A spelling variant of a city (for example Bombay) finds the same place.                            |             |           |
| 3   | Click **Save and choose who gets it**.                                                                                                                            | The page "Who gets this enquiry" shows **Branches and managers** and **Brokers and lorry owners**. Nothing has been sent yet.             |             |           |
| 4   | Remove one broker from the list, then click **Undo**.                                                                                                             | The count line changes ("n will receive this. 1 removed."), then returns.                                                                 |             |           |
| 5   | Click **Post now**.                                                                                                                                               | "Enquiry {number} posted." Write the number in Notes.                                                                                     |             |           |
| 6   | Open the posted enquiry and click **Copy**. Fill in a loading date, and post it.                                                                                  | A new draft is made. The warning "A similar enquiry already exists" lists the first one with its owner. **Post anyway** needs a reason. The owner of the first enquiry is told. |             |           |
| 7   | Open the first enquiry, tab "Timeline". Sign in as the Administrator and open **Administration > Audit log** for this number.                                     | "Created" and "Posted" are listed. The audit log has both actions with who and when.                                                      |             |           |

## E2E-02 Vendor notification

|                |                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Marketing Executive (web portal), Demo broker (Partner app), Administrator (web portal)                                               |
| Stories        | US-M05-05, US-M05-06, US-M08-01, US-M08-02, US-M08-04, US-M08-06, US-M08-11, US-M12-10                                                |
| Precondition   | E2E-01 done. The broker phone is signed in to the Partner app. If phone alerts are not set up yet, check the in-app list only.        |
| Priority       | P1                                                                                                                                    |

| #   | Step                                                                                              | Expected result                                                                                                                | Pass / Fail | Defect ID |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------- | --------- |
| 1   | Open the enquiry, tab "Recipients".                                                               | Each recipient shows a delivery status (sent, delivered, read) with a time. The broker is in the list.                         |             |           |
| 2   | On the broker phone, wait for the alert. Note the time from Post now to the alert.                | The first alert arrives within 10 seconds of posting. Tapping it opens the requirement.                                        |             |           |
| 3   | Broker: open **Requirements for you**.                                                            | The requirement shows route, vehicle type, number of vehicles, loading time and "Quote by". No client rate is shown.           |             |           |
| 4   | Check the message of a broker whose language is Hindi.                                            | The message is in Hindi. The responsible staff name and number are in it.                                                      |             |           |
| 5   | Post a Large (RFQ) enquiry for DEMO-C1 with the customer file attached (or open ENQ-DEMO-004). Check the broker phone. | The broker never receives it. The recipients list has branches and managers only.                                              |             |           |
| 6   | Administrator: open **Communication > Message cost**.                                             | The messages of this post show in the figures, by branch and channel.                                                          |             |           |

## E2E-03 Broker sends a quote from the Partner app

|                |                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Demo broker (Partner app), Marketing Executive (web portal)                                                          |
| Stories        | US-M21-01, US-M21-02, US-M21-14, US-M21-17, US-M06-01, US-M06-02, US-M06-04, US-M06-07, US-M06-08, US-M09-01         |
| Precondition   | E2E-02 done. The coordinator gives a test OTP if OTP sending is not ready.                                           |
| Priority       | P1                                                                                                                   |

| #   | Step                                                                                                                                    | Expected result                                                                                                                                       | Pass / Fail | Defect ID |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Broker: open the Partner app, choose the language, enter mobile 98765 43210, tap **Send OTP**, enter the OTP.                           | The requirements list opens. The guided tour is offered once and can be skipped.                                                                      |             |           |
| 2   | Open the requirement and tap **Send quotation**.                                                                                        | The screen "Your quotation" opens with a rate box, number of vehicles and the availability choice.                                                    |             |           |
| 3   | Type 23500 in the rate box.                                                                                                             | The rate shows in words below the box. A very large rate shows "This rate is too high. Please check."                                                 |             |           |
| 4   | Set 2 vehicles, choose "Available today", tap **Submit quotation**, then **Yes, send**.                                                 | "Quotation sent". The quote shows in **My quotes** as waiting.                                                                                        |             |           |
| 5   | Marketing Executive: keep the enquiry tab "Quotes" open. Do not refresh.                                                                | The quote appears within 5 seconds with source "App". The benchmark columns "Last", "3-mo avg", "Vs benchmark" and "n" are filled.                     |             |           |
| 6   | Broker: change the rate to 23000 before the deadline.                                                                                   | "Quotation changed". The grid row shows "Revised (rev 1)". Old and new rates are in the revision list. There is still one row for this broker.         |             |           |
| 7   | Broker: switch the app to Hindi.                                                                                                        | All screens are in Hindi. The rate keeps the format ₹23,000. Dates look like 03-Dec-2026.                                                             |             |           |
| 8   | Broker: look for another broker's rate, the client name or the client rate.                                                             | None is visible anywhere in the app.                                                                                                                  |             |           |

## E2E-04 Poor network: quote offline and send once

|                |                                                                  |
| -------------- | ---------------------------------------------------------------- |
| Roles and apps | Demo broker (Partner app), Operations Executive (web portal)     |
| Stories        | US-M06-14, US-M21-10, US-M06-08                                  |
| Precondition   | A second requirement is open for quoting.                        |
| Priority       | P1                                                               |

| #   | Step                                                                                  | Expected result                                                                                                                         | Pass / Fail | Defect ID |
| --- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Open the requirement, then switch the phone to aeroplane mode.                        | The screen stays open. A banner says there is no internet.                                                                              |             |           |
| 2   | Enter a rate, tap **Submit quotation**, then **Yes, send**.                           | "Saved. It will be sent when you are online." The quote shows "Not sent - will send when online".                                      |             |           |
| 3   | Open **Unsent items**.                                                                | The quote is listed as "Quote" with **Send now** and **Discard**.                                                                       |             |           |
| 4   | Switch aeroplane mode off. Wait one minute.                                           | The status changes to sent. No "Could not send" message.                                                                                |             |           |
| 5   | Operations Executive: open the quote grid of the requirement.                         | The quote appears exactly once.                                                                                                         |             |           |
| 6   | Repeat steps 1 and 2, then let the quote deadline pass before reconnecting.           | After reconnecting the item says "Closed before it could be sent". The grid does not get the quote unless the late-quote setting accepts it. |             |           |

## E2E-05 Phone quote, compare and select

|                |                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Operations Executive and Marketing Executive (web portal)                                                                   |
| Stories        | US-M06-05, US-M06-07, US-M06-09, US-M06-10, US-M06-12, US-M06-13, US-M06-15, US-M09-05, US-M12-05                           |
| Precondition   | At least two brokers were sent the requirement. One broker is "phone only" and has no app.                                  |
| Priority       | P1                                                                                                                          |

| #   | Step                                                                                                                                         | Expected result                                                                                                                       | Pass / Fail | Defect ID |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Operations Executive: open the quote grid. Look at the contact column of a broker who has not quoted.                                        | The chain "Sent, Delivered, Seen, Called, Quoted" shows where each broker is. Approved-list brokers are shown first.                  |             |           |
| 2   | Click **Enter rate**. Choose the phone-only broker, the line, rate 24500, "How did you get it" = "Phone call", a call note. **Save rate**.   | "Rate saved". The row shows source "Phone call" and "Entered by" your name.                                                           |             |           |
| 3   | Check whether the broker gets a confirmation message.                                                                                         | A confirmation goes to the broker on WhatsApp (when WhatsApp is live). The message log shows it.                                      |             |           |
| 4   | Look at the quote summary and the variance column.                                                                                            | "Lowest quote", "Average quote" and the band (within benchmark, slightly high, high) show with words, not colour alone.               |             |           |
| 5   | Look for "Client rate" and "Margin" as the Operations Executive.                                                                              | Neither is shown. A note says rates are hidden where the role does not allow them.                                                    |             |           |
| 6   | Marketing Executive: on one quote click **Select**, choose the number of vehicles, click **Select broker**.                                   | "{broker} selected." The quote is locked. Other quotes show "Not selected". The lowest quote was not selected on its own.             |             |           |
| 7   | Select the dearer broker for the remaining vehicle.                                                                                           | Allowed. Reliability is shown next to the price. If the costlier-quote check is on, remarks are needed and an approval request goes to the approver (see UAT-M6-08). |             |           |
| 8   | Try to select more vehicles than were required.                                                                                               | Blocked with a clear message.                                                                                                         |             |           |

## E2E-06 Rate sent to client and rate not updated

|                |                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Marketing Executive and Branch Manager (web portal)                                                              |
| Stories        | US-M03-11, US-M03-12, US-M07-12, US-M20-13                                                                       |
| Precondition   | The enquiry from E2E-01 has quotes. ENQ-DEMO-003 ("Rate not updated") is available.                              |
| Priority       | P1                                                                                                               |

| #   | Step                                                                                                   | Expected result                                                                                                                               | Pass / Fail | Defect ID |
| --- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Open the enquiry and click **Rate sent to client**. Enter the rate, the time and how it was sent. Save. | The status becomes "Rate sent to client". Time and your name are stored. The "send rate to client" task is completed.                          |             |           |
| 2   | Open ENQ-DEMO-003.                                                                                     | The message "Rate not updated: the rate has not been sent to the client in time." and the due time show. The status has its own colour and icon. |             |           |
| 3   | Click **Rate sent to client** on it.                                                                   | It is accepted and marked "Rate sent late".                                                                                                    |             |           |
| 4   | Branch Manager: open **Escalations** and look for the rate-not-updated item.                           | The item and the executive's name show in the list.                                                                                           |             |           |
| 5   | Open **Reports > Funnels** and find "Rate not updated".                                                | The count includes this enquiry. "View list" opens the register with the same count.                                                          |             |           |

## E2E-07 Convert to a placement and post it

|                |                                                                                      |
| -------------- | ------------------------------------------------------------------------------------ |
| Roles and apps | Marketing Executive and Branch Manager (web portal)                                  |
| Stories        | US-M03-14, US-M04-01, US-M04-02, US-M04-10, US-M04-11, US-M05-06, US-M05-08          |
| Precondition   | E2E-06 step 1 done.                                                                  |
| Priority       | P1                                                                                   |

| #   | Step                                                                                                                          | Expected result                                                                                                                             | Pass / Fail | Defect ID |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | On the enquiry click **Convert to placement**. Set the number of vehicles and confirm.                                        | A placement is created and linked to the enquiry. The enquiry shows "Converted". Write the placement number (PL-...) in Notes.              |             |           |
| 2   | Open the placement.                                                                                                           | Header, "0 of 2 confirmed", separate "Quote by" and "Placement deadline", loading and unloading points.                                     |             |           |
| 3   | Marketing Executive or Branch Manager (Operations has no Post placement): open **Placements > Post placement** and set the reporting time less than 1 hour from now. | The form refuses: "At least 1 hour from now."                                                                                               |             |           |
| 4   | Set a valid time. Click **Next: choose who gets it**, check the list, then click **Send to these people**.                    | "Placement {number} sent." Free own vehicles near the loading place are offered first, and vendors are not held back while this is checked. |             |           |

## E2E-08 Allocate, confirm and vehicle details

|                |                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Operations Executive (web portal), Demo broker (Partner app)                                                            |
| Stories        | US-M04-03, US-M04-04, US-M04-05, US-M04-06, US-M04-09, US-M04-12, US-M05-13, US-M05-14, US-M11-04, US-M21-03            |
| Precondition   | The placement has a selected quote. A blacklisted vehicle number exists (coordinator to prepare).                       |
| Priority       | P1                                                                                                                      |

| #   | Step                                                                                                                           | Expected result                                                                                                              | Pass / Fail | Defect ID |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Broker: open the requirement and look at "Your vehicles".                                                                      | The vehicles given to the broker show with the agreed rate. "Send the vehicle number and driver details." shows.             |             |           |
| 2   | Broker: tap **Add vehicle and driver**. Enter MH04AB1234, the driver name and a 10-digit driver mobile. Tap **Send details**.  | "Vehicle details sent". A wrong number such as "ABC" is refused with a clear message.                                        |             |           |
| 3   | Operations Executive: open the placement. The line shows the details. Click **Confirm**.                                       | "Vehicle confirmed." "1 of 2 confirmed". Status "Partially placed". The line shows its source (broker).                      |             |           |
| 4   | On the second line enter the blacklisted vehicle number.                                                                       | Blocked with the reason. The line stays unconfirmed.                                                                         |             |           |
| 5   | On the second line click **Confirm** with no vehicle number.                                                                   | Blocked: "Vehicle number and driver mobile are needed before a vehicle can be confirmed."                                    |             |           |
| 6   | Allocate one own-fleet vehicle to the second line and confirm.                                                                 | The line is confirmed without a quote. Status "Fully placed". The source shows "Own fleet".                                  |             |           |
| 7   | On a confirmed broker line click **Vendor backed out** and choose a reason.                                                    | The line returns to "needed". Progress goes down by one and the status goes back to "Partially placed".                      |             |           |
| 8   | Confirm the replacement and click **Mark completed**.                                                                          | Status "Completed". The Partner app shows the placement for the broker.                                                      |             |           |

## E2E-09 Missed acknowledgement: escalation up the chain

|                |                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Roles and apps | Marketing Executive, Operations Executive, Branch Manager, Regional Manager (web portal and Team / Management app)                                                 |
| Stories        | US-M07-01, US-M07-02, US-M07-03, US-M07-04, US-M07-05, US-M07-06, US-M07-07, US-M07-09, US-M07-10, US-M01-07, US-M01-08                       |
| Precondition   | The coordinator has prepared a Regional Manager and a Zonal Head login. Timers on staging are set short for the test (Administration > Settings > Timers). |
| Priority       | P1                                                                                                                                            |

| #   | Step                                                                                                              | Expected result                                                                                                                         | Pass / Fail | Defect ID |
| --- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Marketing Executive or Branch Manager: post a new placement. Do not open the task.                                                                       | A task "Acknowledge requirement" appears for the executive with "Time left" counting down. Red means late.                              |             |           |
| 2   | Wait for the first timer (default 10 minutes).                                                                    | A reminder reaches the executive and the backup.                                                                                        |             |           |
| 3   | Branch Manager: open **Escalations > Escalation board**.                                                          | The branch shows the task as escalated at level 1, "Sent to {name}", reason "Not acknowledged in time".                                 |             |           |
| 4   | Wait for the next timers. Regional Manager and Zonal Head: check their lists.                                     | Each level that fires shows with its time. A level with nobody in it is skipped. The branch shows red.                                  |             |           |
| 5   | Let the placement deadline pass without a full placement.                                                         | The placement turns red and becomes Critical. It is never closed by itself. MD and Directors see it in the red items.                   |             |           |
| 6   | Branch Manager: click **Acknowledge escalation**.                                                                 | "Escalation acknowledged." The board shows "Acknowledged".                                                                              |             |           |
| 7   | Operations Executive: on another task click **Need help**, write a reason, click **Send to manager**.             | "Your manager has been informed." The manager's list shows it with the reason.                                                          |             |           |
| 8   | Branch Manager: reassign a task to the Marketing Executive with a reason.                                         | "Task reassigned." The history keeps the old owner. The new owner is told and the clock does not restart.                               |             |           |
| 9   | Open a task, click **Pause**, choose a reason, then **Resume**.                                                   | "Clock paused" and "Clock resumed". The time left stops and then continues. Both events are in the history.                             |             |           |
| 10  | Post a task at 17:50 on a working day (or ask the coordinator to set the branch closing time near the current time). | The timer stops at closing time and continues the next working morning. No escalation fires overnight.                               |             |           |

## E2E-10 Confidential data across roles

|                |                                                                                           |
| -------------- | ----------------------------------------------------------------------------------------- |
| Roles and apps | Operations Executive, Marketing Executive, Managing Director, Branch Manager, Demo broker |
| Stories        | US-M12-02, US-M12-03, US-M12-04, US-M12-05, US-M12-10, US-M12-11, US-M09-06               |
| Precondition   | The load from E2E-01 to E2E-08 exists, with a client rate entered on the enquiry.         |
| Priority       | P1                                                                                        |

| #   | Step                                                                                                          | Expected result                                                                                                    | Pass / Fail | Defect ID |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------- | --------- |
| 1   | Operations Executive: open the enquiry, the placement, the quote grid, and export the registers to Excel.      | No client rate and no margin anywhere: not on screen, not in the export.                                           |             |           |
| 2   | Marketing Executive: open the same enquiry.                                                                    | The client rate is visible. Margin is visible only if that field group was given.                                  |             |           |
| 3   | Managing Director: open the same placement and quote grid.                                                     | Client rate and margin are visible.                                                                                |             |           |
| 4   | Branch Manager (Mumbai): type the web address of a record of another branch.                                   | "Not found". No data is shown.                                                                                     |             |           |
| 5   | Broker: look in the app for an internal remark, the client rate or another broker's rate.                      | None is visible.                                                                                                   |             |           |

## E2E-11 Reports and dashboards agree with the records

|                |                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Roles and apps | Managing Director, Branch Manager, Operations Executive (web portal and Management app)                                                          |
| Stories        | US-M13-01, US-M13-03, US-M13-04, US-M13-05, US-M13-07, US-M13-08, US-M13-09, US-M13-11, US-M13-12, US-M20-01, US-M20-03, US-M20-04, US-M20-05, US-M09-03 |
| Precondition   | The load from E2E-01 to E2E-09 has been run.                                                                                                     |
| Priority       | P1                                                                                                                                               |

| #   | Step                                                                                         | Expected result                                                                                                                       | Pass / Fail | Defect ID |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Managing Director: open **Overview** and time it from click to numbers.                      | Tiles show numbers in under 2 seconds. "Data as of" is shown.                                                                         |             |           |
| 2   | Open **Reports > Funnels**, "Last 30 days", group by Branch.                                 | For Mumbai, "Received" equals the number of rows in **Reports > Registers > Enquiries** for the same dates.                           |             |           |
| 3   | Click **View list** beside a stage.                                                          | The register opens already filtered, with the same total.                                                                             |             |           |
| 4   | Open the card "Vehicles by source".                                                          | Own fleet, Lorry owner, Broker and Broker-cum-owner add up to 100. The counts match the confirmed lines of E2E-08.                    |             |           |
| 5   | Open **Reports > Registers > Failed placements** and **Lost business**.                      | A failed placement shows with its reason. Lost business lists enquiries closed as lost.                                               |             |           |
| 6   | Operations Executive: export the Placements register to Excel.                               | The file matches the screen. No confidential column.                                                                                  |             |           |
| 7   | Management app (MD): open the home screen.                                                   | Red items, KPI tiles and the two funnels show. Tapping a red item opens the record. Figures match the web portal.                     |             |           |
| 8   | Open **Vendor finder** for the route and vehicle type.                                       | Past vendors show with the last rate (if the role may see rates) and phone. One tap opens the call or chat.                           |             |           |
| 9   | Open **Rate history** for the route.                                                         | The completed placement from E2E-08 is in the averages. Failed placements and own-fleet internal rates are not.                       |             |           |

## E2E-12 Day in the life by role (smoke check)

A short check that each role can sign in, reach its home screen and find help. Use it after every fix batch.

| #   | Role and app                    | Step                                                                                | Expected result                                                                        | Pass / Fail | Defect ID |
| --- | ------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------- | --------- |
| 1   | Broker, Partner app             | Sign in with mobile and OTP. Open **Help** and tap **Call helpdesk**.               | Requirements list opens. The phone dialler opens with the helpdesk number.             |             |           |
| 2   | Operations Executive, Team app  | Sign in. Open **Tasks** and acknowledge one task ("Seen, I will do it").            | Home tiles show. The task is acknowledged.                                             |             |           |
| 3   | Marketing Executive, web portal | Sign in. Open **Enquiries**. Click the "?" help button.                             | The list opens. The help video for the screen opens in the chosen language.            |             |           |
| 4   | Branch Manager, Management app | Sign in. Open the home screen and **Tasks**.                                        | Red items and the tasks of the team show.                                              |             |           |
| 5   | Managing Director, web portal   | Sign in and open **Announcements**. Send a test announcement in English and Hindi.  | It reaches the chosen audience. Read counts show.                                      |             |           |
| 6   | Administrator, web portal       | Sign in. Open **Administration > Audit log** and filter on the E2E enquiry number.  | The whole life of the load is listed in order, with actor and time. No row can be edited. |          |           |
| 7   | Any staff user                  | Leave the portal idle until the idle limit.                                         | A "Still there?" box with a countdown shows, then the user is signed out.              |             |           |
| 8   | Any staff user (not MD, Director, CMO, CFO, administrator), web portal and Team app | On the sign-in page or screen click **Forgot password?**. | The reset page opens and asks for the email or mobile number. See UAT-M12-07 and UAT-M12-08. |             |           |

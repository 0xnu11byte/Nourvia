# River District · The screen walkthrough

[Start the public demo](https://nourvia-web.amplify.app/demo/) · [Animated README](../../../README.md) · [Still edition](../README.md)

The six workspaces share a fictional evening. Use the **sidebar in the same tab** so the next person sees the last person’s decision. Screenshots below show the deployed website in a desktop browser. The clock is simulated. Batch numbers can change if you submit another offer.

[Plan](#plan) · [Offer](#offer) · [Review](#review) · [Reassign](#reassign) · [Receive](#receive) · [Recover](#recover)

## Start

On the [homepage](https://nourvia-web.amplify.app/), choose **How it works**. Change the number of registrations to see how the first batch and standby portions fit together. Return to the top and select **Launch Interactive Demo**.

![The interactive portion chart separates the first 172 portions from eight on standby.](prevention.jpg)

Choose **Kitchen**. For this walkthrough, use the demo workspaces instead of Partner Sign-In. To repeat the scenario from the beginning, choose **Reset** and confirm.

![Six workspaces share one fictional replay in this browser tab.](workspaces.jpg)

## Plan

Leave the sample dinner at **200 registrations**, roasted vegetables and rice, clear weather and no event. Select **Estimate demand**. Read the blue point as expected attendance and the shaded area as the simulated range.

![Dinner planning shows 200 registrations, 172 expected diners and eight extra portions of capacity.](demand.jpg)

Open **NOVA** in the lower right. Choose **Help plan 200 dinner registrations**. Check the proposed inputs. For this walkthrough, choose **Discard** and close the panel. The donor case works independently.

![NOVA shows the date, menu and registrations for review, with Confirm action and Discard controls.](nova.jpg)

## Offer

Switch to **Donor** and choose **Use demo QR**. Check the quantity and handling information in the preview. Select **Submit for review** once. The batch enters a hold while an administrator reviews it.

![Riverside Catering checks a preview of 45 packed vegetarian meals before submitting the batch.](donor.jpg)

## Review

Open **Admin**. Find the new **45-meal** batch, shown here as **#50**. Leave the 12- and 18-meal holds alone. Select **Review batch #50**, read the simulated evidence and check the **20:30** pickup cutoff and **21:15** deadline. Enter a reason such as *Demo handling records and pickup window reviewed*. Choose **Approve batch** for this fictional example.

![An administrator checks handling records, a pickup cutoff and the partner deadline for batch 50.](review.jpg)

Under **Receiving capacity**, choose **Propose route #50**. A proposed route shows what could fit. Check B’s 30 and C’s 15 before pressing **Reserve & assign V1**. A has capacity but no open request.

![The proposed route assigns 30 meals to B and 15 to C. A has no open demand.](routing.jpg)

## Reassign

In **Volunteer**, choose **Volunteer 1** and **Accept trip**. Before pickup, enter *Vehicle breakdown* in **Trip reason** and select **Cancel trip**. Look for **Claim revoked**. This driver can no longer collect the meals.

![Volunteer 1 has no active route and sees that pickup is blocked after cancellation.](cancellation.jpg)

Return to **Admin → Recheck route #50 → Reserve & assign V2**. In **Volunteer**, switch **Demo identity** to **Volunteer 2**. Select **Accept trip**, then **Confirm pickup**. The replacement now has 45 meals in transit.

![Volunteer 2 carries 45 meals on the way to Shelter B at 20:15.](pickup.jpg)

## Receive

In **Shelter**, switch **Demo identity** to **Shelter B**. Select **Accept match → Confirm receipt**. Two earlier receipts account for 40 meals. This delivery of 30 brings B to its requested 70.

![Shelter B confirms a delivery of 30 meals, bringing its own total to 70.](shelter-b.jpg)

Check **Admin** before finishing the second stop. Across the district, 90 meals are confirmed and 15 are still on the road.

![The operations center counts 90 delivered meals and four receipts with the trip still in transit.](in-transit.jpg)

Return to **Shelter**, select **Shelter C** and repeat **Accept match → Confirm receipt**. C’s request closes at 15.

![Shelter C confirms receipt of the remaining 15 meals at 20:43.](shelter-c.jpg)

Check **Admin** again. Three earlier receipts plus two new receipts give **five**. The 60 earlier meals plus 45 new meals give **105**. The separate processing total is still **24 kg**.

![The completed route brings the total to 105 meals and five receipts. Processed weight is still 24 kg.](delivery.jpg)

## Recover

Open **Recovery**. Leave the default vegetable scraps, capacity and slot in place. Follow **Declare & schedule → Record collection → Confirm recovery receipt → Confirm processing**. Batch **R-08** provides its own processing proof.

![Recovery records eight kilograms of vegetable scraps through collection, receipt and processing.](recovery.jpg)

Return to **Admin**. Only the weight has changed since the previous screenshot.

![Final operations dashboard with 105 meals delivered, five receipts, 32 kg processed and two holds.](totals.jpg)

| District measure | At start | At finish | Change |
| --- | ---: | ---: | ---: |
| Meals confirmed | 60 | 105 | +45 |
| Unique receipts | 3 | 5 | +2 |
| Material processed | 24 kg | 32 kg | +8 kg |
| Batches on hold | 2 | 2 | 0 |

These counters describe the fictional replay. They do not measure real-world waste prevention.

[Replay from the start](#start) · [Read the model evidence](../../../README.md#model-evidence) · [Explore the architecture](../../../README.md#architecture)

# The stats

How every number in the game is counted.

- **Tokens:** input + output + cache writes + cache reads.
- **Cost:** all sources use [LiteLLM's table](https://github.com/BerriAI/litellm), refreshed daily, including
  reasoning-effort matching. If no model price matches, Cursor uses the API's `chargedCents`, falling back to
  `tokenUsage.totalCents`, preserving zero and fractional cents. Reported values reflect usage-time costs and credit
  adjustments; there are no hardcoded Cursor rates. Models without either a price or a reported cost contribute $0.
  These totals combine current model-price estimates with historical reported usage values; they are not
  subscription invoices.
- **Parallelism ×:** the average number of agents running at the same time, measured over the time you had at least
  one running. Three agents working through the same hour is 3.0×. Time is measured in 5-minute buckets, subagents
  count as agents, and you need at least 1 active hour in the range to be ranked.
- **Peak agents:** the most agents running at once.
- **Tokens / active hour:** tokens divided by hours with at least one agent running.
- **Days** are Copenhagen days for everyone: one world, one clock.
- **Level** comes from lifetime tokens (1M → Lv1, 1B → Lv7, 50B → Lv50). Past level 50 you can take a prestige:
  another 50 levels of 1B tokens each, with its own rewards.
- **Houses** show how hard a company's heaviest users push: the 30-day tokens of its top five, averaged over as many
  of them as there are (a solo founder counts alone), so light users don't drag a house down. Under 100M each is a
  cellar hatch in a fenced yard; then a shack (100M), cottage (1B), two-storey house (5B), villa (15B) and a mansion
  with a tower (40B).
- **Coins:** from the day you sign up, every day pays `1.5 × (tokens ÷ 1M)^0.6`: 100M tokens is 23 coins, 1B is 94.
  Finishing a day 1st, 2nd or 3rd adds 25, 15 or 10. Days in a row raise a multiplier on a day's token and quest
  coins: ×1 on the first, +0.5 each day after, up to ×3; a missed day starts it again. Each level pays coins once
  (every tenth level more, with a title and an item), each badge tier 40 to 2,000, each trophy up to 400, and using a new model
  on its launch day 25. (Days before 27 Oct 2026 are paid at `√(tokens ÷ 1M)` and 27 Oct at `2.5 ×`, as they were
  then.)
- **Green hours:** the town reads west Denmark's power grid (price area DK1, from Energinet's free
  [Energi Data Service](https://www.energidataservice.dk)). An hour is green when the hour before it ran at 75 g
  CO₂/kWh or less; a banner says so, and tokens burned in it pay a bonus on top (`¼ √(tokens ÷ 1M)`: 100M green
  tokens is 2 coins). The price board on the square's north-east lamp post shows the power price, and when it's in
  the day's dearest quarter (and over 1 kr/kWh) the street lamps burn dimmer.
- **Quests:** three a day, worth 5, 10 and 15 coins, picked for you and scaled to your own last 30 days (at most 30
  a day), plus a weekly one for 75. Some are errands in town. Badges climb bronze, silver, gold and diamond, and the
  longest ladders go on to mythic and cosmic (a 100B-token day, 1000 agents at once); the town hears of gold and up.
  Trophies are the silly coincidences on your office shelf, 42 of them.
- **The raid:** every Monday at 08:00 a ladder of five bosses opens in the Raid Dungeon, down the gate in the
  square, easiest first. Clear all five and the ladder rests until next Monday, when it comes back one level up
  (The Rate Limit II…) and 10% tougher; fall short and next Monday it starts again at the same level. Every token
  you sync hits the one up now, no cap, and every PR you open is a 25M special attack. When one falls the next, 1.5×
  tougher, appears at once; each kill pays everyone who'd hit for 10M or more that week by then 40, 100, 200, 300
  and 400 coins (and 10% more for each level the ladder is up). Everyone with agents running sits at a desk in the
  dungeon, wherever they are, firing magic missiles (and a robot minion per extra agent) as fast as they burn
  tokens: that's the show, the hits are the synced tokens.
  Each boss also drops its own loot: every raider a kill pays rolls each of its four items, from a 40% common to a
  2% legendary (Golden Hourglass, Infinite Context Crown…), and each level of the ladder multiplies the odds by
  1.05, to at most ten times the first level's. Rolls are fixed per week, rung and player, so nobody can reroll. Loot is worn or placed like shop
  items, and can be traded.

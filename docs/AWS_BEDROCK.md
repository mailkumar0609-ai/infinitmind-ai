# Claude on Amazon Bedrock (using the AWS credit)

The app calls Claude through Bedrock when `LLM_PROVIDER=bedrock` (`src/lib/llm.ts`, no AWS SDK, one bearer token).
Everything else (teaching, doubts, Raise hand, lesson checks) keeps working unchanged.

## 1. AWS account (you)
1. Check the $100 credit: AWS console → Billing and Cost Management → Credits. Note the expiry date.
2. Bedrock → Model catalog → Anthropic → request access to the Claude 5 models you need (Sonnet, Haiku). Fill the
   use-case form if asked. Approval can take a short while.
3. Pick ONE region where those models show as available and note it (the code default is `ap-southeast-2`; set
   `AWS_REGION` to whatever you chose).
4. Create a dedicated IAM user (for example `infinitmind-bedrock`), not your root login. Attach only Bedrock invoke
   permission (`bedrock:InvokeModel`, `bedrock:InvokeModelWithResponseStream`).
5. Bedrock → API keys → create a long-term Bedrock API key for that user. Set an expiry date and put a reminder in
   your calendar to rotate it. Copy it once; do not paste it in chat.
6. Billing → Budgets → create a budget of $100 (or $80 to leave margin) with email alerts at 50%, 80% and 100%.

## 2. Vercel environment (production only)
| Variable | Value | Secret? |
|---|---|---|
| `LLM_PROVIDER` | `bedrock` | no |
| `AWS_BEARER_TOKEN_BEDROCK` | the Bedrock API key from step 5 | yes |
| `AWS_REGION` | the region from step 3 | no |
| `LLM_MODEL` | the Sonnet model id from the Bedrock catalog (inference-profile id if the catalog shows one) | no |
| `LLM_FAST_MODEL` | the Haiku model id from the catalog | no |
| `LLM_MONTHLY_BUDGET_USD` | a value below the AWS budget, for example `80` | no |

Then redeploy production (Vercel does not auto-deploy this repo). Keep `ANTHROPIC_API_KEY` in place so you can switch
back by changing `LLM_PROVIDER` to `anthropic`.

## 3. Check it works (before opening signups)
- `/api/health` shows `aiProvider: "bedrock"` and `ai: true`.
- Ask one doubt in the app. It should answer within about 25 seconds.
- AWS console → Bedrock → Model invocation logs or Cost Explorer: one call shows up with a cost.
- Watchdog: the "credit balance is too low" alert is about Anthropic and will not fire for Bedrock; watch the
  Billing budget emails instead.

## Open questions to check in the AWS console
- Whether Anthropic models on Bedrock are charged to the credit. They are sold through AWS Marketplace, and credit
  eligibility for Marketplace charges varies. Check Billing → Credits after the first calls. If the card is charged,
  stop and switch `LLM_PROVIDER` back.
- The cost guard (`LLM_MONTHLY_BUDGET_USD`) needs the Bedrock prices for the models you pick. Confirm the app's price
  table covers them before relying on the cap.
- Lesson writing: the bake-off in `scripts/lessons/compare_models.ts` has not been run on Bedrock yet.

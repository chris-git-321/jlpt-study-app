# JLPT SRS — a spaced-repetition flashcard app

A serverless flashcard app for reviewing JLPT vocab and kanji on a spaced-repetition
schedule (Leitner system). Built to use daily while studying, and to demonstrate a
real serverless AWS architecture: auth, API, compute, and data, with IAM scoped
per function instead of one shared role.

## Architecture

```
Browser --> Amplify Hosting (static site, deployed via GitHub CI/CD)
   |
   |-- sign in --> Cognito Hosted UI (issues a JWT)
   |
   '-- API calls --> API Gateway (HTTP API, validates the JWT)
                         |
                         '--> Lambda (one function per action)
                                 |
                                 '--> DynamoDB (single table)
```

- **Amplify** hosts the static frontend and redeploys automatically on every push to `main`.
- **Cognito** handles sign-up/sign-in via its Hosted UI — no auth code written by hand.
- **API Gateway** (HTTP API) checks the Cognito JWT on every request before it reaches a Lambda.
- **Lambda** — four small functions, each doing one thing (see below).
- **DynamoDB** — one table, single-table design, with a GSI for the daily review query.

## Data model

One table (`jlpt-srs-table`), two item shapes:

| PK | SK | Holds |
|---|---|---|
| `CARD#<cardId>` | `META` | A vocab/kanji card in the shared bank — term, reading, meaning, level, type |
| `USER#<userId>` | `PROGRESS#<cardId>` | One user's SRS state for that card — box, nextReviewDate, lastResult |

A GSI (`DueCardsIndex`, keyed on `PK` + `nextReviewDate`) lets `getDueCards` run a
single `Query` for "what's due for this user today" instead of scanning the table.

## Why each Lambda's IAM role is scoped the way it is

Instead of one shared "CRUD on the table" policy, each function gets only what it needs:

| Function | Route | Can do | Can't do |
|---|---|---|---|
| `getDueCards` | `GET /cards/due` | `Query` | Write anything |
| `submitAnswer` | `POST /cards/answer` | `UpdateItem` | Touch the shared card bank, read/scan anything |
| `addCard` | `POST /cards` | `PutItem` | Read or modify any user's progress |
| `getStats` | `GET /stats` | `Query` | Write anything |

If `submitAnswer` ever had a bug, the worst it could do is corrupt one user's
progress record — it has no path to the card bank at all. That's the
least-privilege argument worth being able to explain out loud.

## Deploying it

### Prerequisites
- An AWS account ([AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) configured with `aws configure`)
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html)
- Node.js 20.x (just for local testing — Lambda's runtime already includes the AWS SDK v3, so there's nothing to `npm install`)

### 1. Deploy the backend
```bash
cd backend
sam build
sam deploy --guided
```
Accept the defaults, confirm the IAM-related prompts (the template creates the
roles described above), and let it deploy. When it finishes, copy the three
values from the **Outputs** section — `ApiUrl`, `CognitoDomain`, `UserPoolClientId`.

### 2. Fill in the frontend config
Paste those three values into `frontend/config.js`.

### 3. Run it locally first
Cognito's Hosted UI needs a real `redirect_uri` to send the browser back to, and
`file://` URLs don't work for this. Serve the folder instead:
```bash
npx http-server frontend -p 8080
```
Visit `http://localhost:8080`, sign in, and confirm everything connects. If you
get redirected but nothing loads, double-check `config.js` and the browser console.

### 4. Add some cards to the bank
```bash
API_URL="<the ApiUrl value from sam deploy>"
TOKEN="<an id token from signing in>"
curl -X POST "$API_URL/cards" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"term":"言葉","reading":"ことば","meaning":"word, language","level":"N3","type":"vocab"}'
```
`seed/sample-cards.json` has ten ready-made N3/N2 entries you can loop through the same way.

**Known MVP gap:** adding a card to the bank doesn't automatically put it in
your review queue — `getDueCards` only returns cards that already have a
`PROGRESS#` item. For now, seed an initial progress record directly:
```bash
aws dynamodb put-item --table-name jlpt-srs-table --item '{
  "PK": {"S": "USER#<your-cognito-sub>"},
  "SK": {"S": "PROGRESS#<cardId>"},
  "box": {"N": "1"},
  "nextReviewDate": {"S": "2026-06-23"}
}'
```
A real `POST /cards/{id}/enroll` endpoint is the natural next feature to add.

### 5. Deploy the frontend via Amplify
In the Amplify console, connect this GitHub repo, point it at the `frontend/`
folder using the included `amplify.yml`, and deploy. Then:
1. Update the Cognito User Pool Client's **Callback URLs** and **Logout URLs**
   to your real Amplify domain (you can do this in the Cognito console, or
   re-run `sam deploy` after editing `CallbackURLs`/`LogoutURLs` in `template.yaml`).
2. Update `redirectUri` in `frontend/config.js` to match, and push again.

## Cost

Every piece here is either Always Free at this scale (Lambda, DynamoDB on-demand,
IAM) or charges fractions of a cent per request (API Gateway, Cognito well under
its free MAU tier for one user). Set a small AWS Budget alert before you deploy,
just as a tripwire.

## Possible next steps
- A `submitAnswer` upgrade to read the card's current box server-side instead of trusting the client
- Quiz mode (multiple choice) alongside the flashcard review
- A timed mock-exam simulator
- GitHub Actions workflow to run `sam validate` / a lint check on pull requests

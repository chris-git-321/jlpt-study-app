# JLPT SRS — a spaced-repetition flashcard app

A serverless flashcard app for reviewing JLPT vocab and kanji on a spaced-repetition
schedule. Built to use daily while studying, and to demonstrate a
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
- **Cognito** handles sign-up/sign-in via its Hosted UI with no auth code written by hand.
- **API Gateway** (HTTP API) checks the Cognito JWT on every request before it reaches a Lambda.
- **Lambda** — four small functions, each doing one thing .
- **DynamoDB** — one table, single-table design, with a GSI for the daily review query.

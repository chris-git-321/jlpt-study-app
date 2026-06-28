#!/usr/bin/env node
// Seeds the shared card bank AND this user's initial review queue, using
// every entry in sample-cards.json. Run once to load all 10 starter words
// instead of doing it one curl/put-item pair at a time.
//
// Usage:
//   cd seed
//   npm install          (only needed the first time)
//   TOKEN="<id token>" API_URL="<your ApiUrl>" node seed-cards.js
//
// TOKEN  - copy from DevTools > Application > Local Storage > idToken.
//          Expires in ~1 hour, so run this script right after copying it.
// API_URL - the ApiUrl value from `sam deploy` outputs.
//
// This script calls your live API to add each card (so it goes through the
// same addCard Lambda and IAM role as everything else), then writes the
// matching progress record straight to DynamoDB using your AWS CLI
// credentials - the same ones `aws` commands on your machine already use.

const fs = require("fs");
const path = require("path");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");

const TOKEN = process.env.TOKEN;
const API_URL = process.env.API_URL;
const TABLE_NAME = process.env.TABLE_NAME || "jlpt-srs-table";
const REGION = process.env.REGION || "ap-northeast-1";

if (!TOKEN || !API_URL) {
  console.error(
    "Missing TOKEN or API_URL. Run it like:\n" +
      '  TOKEN="<id token>" API_URL="<your ApiUrl>" node seed-cards.js'
  );
  process.exit(1);
}

function decodeSub(token) {
  const payload = token.split(".")[1];
  const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
  const json = Buffer.from(padded, "base64").toString("utf8");
  return JSON.parse(json).sub;
}

async function main() {
  const userId = decodeSub(TOKEN);
  const today = new Date().toISOString().split("T")[0];

  const cardsPath = path.join(__dirname, "sample-cards.json");
  const cards = JSON.parse(fs.readFileSync(cardsPath, "utf8"));

  const client = new DynamoDBClient({ region: REGION });
  const docClient = DynamoDBDocumentClient.from(client);

  let succeeded = 0;

  for (const card of cards) {
    // 1. Add the card to the shared bank via the real API.
    const res = await fetch(`${API_URL}/cards`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(card),
    });

    if (!res.ok) {
      console.error(`Failed to add ${card.term}: HTTP ${res.status} - ${await res.text()}`);
      continue;
    }

    const { cardId } = await res.json();

    // 2. Put it into this user's queue, due today, starting in box 1.
    await docClient.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: `USER#${userId}`,
          SK: `PROGRESS#${cardId}`,
          box: 1,
          nextReviewDate: today,
        },
      })
    );

    console.log(`Added ${card.term} (${card.reading}) - ${cardId}`);
    succeeded += 1;
  }

  console.log(`\nDone: ${succeeded}/${cards.length} cards seeded.`);
}

main().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
